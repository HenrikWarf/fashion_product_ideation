from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
import os
import uuid
import asyncio
import vertexai
from vertexai.preview.vision_models import ImageGenerationModel
from typing import Optional, List, Dict
from google import genai
from google.genai import types
import base64

# Initialize Vertex AI
try:
    vertexai.init()
except Exception as e:
    print(f"Vertex AI initialization failed: {e}")

# Configure Gemini
api_key = os.getenv("GOOGLE_API_KEY")
if not api_key:
    raise Exception("GOOGLE_API_KEY not found in .env file")

creative_studio_router = APIRouter()

class ImageRequest(BaseModel):
    prompt: str
    negative_prompt: Optional[str] = None
    aspect_ratio: Optional[str] = None
    seed: Optional[int] = None
    enhance_prompt: Optional[bool] = False

class ConversationRequest(BaseModel):
    history: List[Dict[str, str]]

@creative_studio_router.post("/generate")
async def generate_images(request: ImageRequest):
    if not request.prompt:
        raise HTTPException(status_code=400, detail="Prompt is required")

    try:
        image_model = ImageGenerationModel.from_pretrained("imagen-4.0-generate-001")
        
        images_dir = "frontend/generated_images"
        os.makedirs(images_dir, exist_ok=True)

        async def generate_and_save_image(prompt, negative_prompt, aspect_ratio, seed, enhance_prompt, view):
            full_prompt = f"Generate the *exact same* product as described in the main prompt. This is crucial: the garment's design, details, and overall appearance must be absolutely identical across all views. Render this identical product from the {view} view. {prompt}"
            
            # Combine existing negative prompt with new consistency negative prompt
            consistency_negative_prompt = "different product, variations, inconsistent design, altered details, new garment"
            combined_negative_prompt = f"{negative_prompt}, {consistency_negative_prompt}" if negative_prompt else consistency_negative_prompt

            print(f"Generating image with prompt: {full_prompt}")
            response = image_model.generate_images(
                prompt=full_prompt,
                negative_prompt=combined_negative_prompt,
                aspect_ratio=aspect_ratio,
                seed=seed,
            )
            img_filename = f"{uuid.uuid4()}.png"
            img_path = os.path.join(images_dir, img_filename)
            response[0].save(location=img_path)
            return f"/generated_images/{img_filename}"

        tasks = [generate_and_save_image(request.prompt, request.negative_prompt, request.aspect_ratio, request.seed, request.enhance_prompt, view) for view in ["front", "back", "side"]]
        
        image_urls = await asyncio.gather(*tasks)
        
        return {"image_urls": image_urls}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@creative_studio_router.post("/guided-creation/start")
async def start_guided_creation():
    return {"question": "Welcome to Guided Fashion Creation! What is the core garment you want to create today? (e.g., a summer dress, a winter coat, a pair of jeans)"}

@creative_studio_router.post("/guided-creation/evaluate-and-get-next-step")
async def evaluate_and_get_next_step(request: ConversationRequest):
    evaluation_model = genai.GenerativeModel('gemini-2.5-flash')
    evaluation_prompt = f"""You are a fashion design assistant. Your task is to evaluate the following conversation and determine if you have enough information to generate a detailed image prompt for a fashion product. The key information needed is: the core garment, the target audience, the mood/aesthetic, colors/patterns, and key design details.

Based on the conversation below, respond with only one of the following words:
- \"CONTINUE\" if you need more information.
- \"GENERATE\" if you have enough information.

Conversation:
{request.history}"""
    evaluation_response = evaluation_model.generate_content(evaluation_prompt)
    decision = evaluation_response.text.strip().upper()

    if decision == "CONTINUE":
        question_model = genai.GenerativeModel('gemini-2.5-flash')
        question_prompt = f"You are a fashion design assistant. Based on the conversation so far, ask the next logical question to help the user design a fashion product. The question should be engaging and provide some suggestions or options to guide the user. Ask only one question. Here is the conversation so far:\n\n{request.history}"
        question_response = question_model.generate_content(question_prompt)
        return {"decision": "CONTINUE", "question": question_response.text}
    elif decision == "GENERATE":
        prompt_model = genai.GenerativeModel('gemini-2.5-flash')
        prompt_prompt = f"""You are a fashion design assistant. Based on the following conversation, create a detailed and creative prompt for an image generation model to create a fashion product. The prompt should be a single string and explicitly instruct the image generation model to show the *entire* product, from head to toe or in its complete form, ensuring no parts are cut off or missing. Here is the conversation:

{request.history}"""
        prompt_response = prompt_model.generate_content(prompt_prompt)
        return {"decision": "GENERATE", "prompt": prompt_response.text}
    else:
        # Fallback in case the model returns something unexpected
        return {"decision": "CONTINUE", "question": "I'm sorry, I'm having a little trouble. Could you please tell me more about what you're looking for?"}

@creative_studio_router.post("/image-to-prompt")
async def image_to_prompt(file: UploadFile = File(...)):
    try:
        # Save the uploaded file temporarily
        temp_file_path = f"temp_uploads/{file.filename}"
        os.makedirs("temp_uploads", exist_ok=True)
        with open(temp_file_path, "wb") as buffer:
            buffer.write(await file.read())

        # Initialize the client
        client = genai.Client()

        # Upload the file to Gemini
        image_file = client.files.upload(file=temp_file_path)

        # Use a multimodal model for image analysis
        vision_model = genai.GenerativeModel('gemini-1.5-flash')
        
        # Prompt to extract structured information
        analysis_prompt = [
            image_file, # Use the uploaded file directly
            "Analyze this image of a fashion product. Extract key details such as garment type, style, colors, patterns, materials, and any unique design features. Provide this information in a structured, concise manner, suitable for generating an image prompt."
        ]
        
        analysis_response = vision_model.generate_content(analysis_prompt)
        extracted_info = analysis_response.text

        # Use another Gemini call to convert extracted info into a detailed image generation prompt
        prompt_model = genai.GenerativeModel('gemini-2.5-flash')
        prompt_creation_prompt = f"""Based on the following extracted fashion product details, create a detailed and creative prompt for an image generation model. The prompt should be a single string and explicitly instruct the image generation model to show the *entire* product, from head to toe or in its complete form, ensuring no parts are cut off or missing. Here are the extracted details:

{extracted_info}"""
        
        prompt_response = prompt_model.generate_content(prompt_creation_prompt)
        generated_prompt = prompt_response.text
        
        # Delete the temporary file
        client.files.delete(name=image_file.name)
        os.remove(temp_file_path)

        return {"prompt": generated_prompt}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@creative_studio_router.post("/edit-and-recreate-image")
async def edit_and_recreate_image(file: UploadFile = File(...), prompt: str = Form(...)):
    try:
        image_bytes = await file.read()

        client = genai.Client(
            vertexai=True,
            project="ml-developer-project-fe07",
            location="global"
        )

        image_part = types.Part.from_bytes(
            data=image_bytes,
            mime_type=file.content_type
        )

        model = "gemini-2.5-flash-image-preview"
        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(text=prompt),
                    image_part
                ]
            )
        ]

        generate_content_config = types.GenerateContentConfig(
            temperature=1,
            top_p=0.95,
            max_output_tokens=32768,
            response_modalities=["TEXT", "IMAGE"],
            safety_settings=[
                types.SafetySetting(
                    category="HARM_CATEGORY_HATE_SPEECH",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_DANGEROUS_CONTENT",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_SEXUALLY_EXPLICIT",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_HARASSMENT",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_IMAGE_HATE",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_IMAGE_DANGEROUS_CONTENT",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_IMAGE_HARASSMENT",
                    threshold="OFF"
                ), types.SafetySetting(
                    category="HARM_CATEGORY_IMAGE_SEXUALLY_EXPLICIT",
                    threshold="OFF"
                )],
        )

        images_dir = "frontend/generated_images"
        os.makedirs(images_dir, exist_ok=True)
        image_urls = []

        response = client.models.generate_content_stream(
            model=model,
            contents=contents,
            config=generate_content_config,
        )

        for chunk in response:
            for candidate in chunk.candidates:
                for part in candidate.content.parts:
                    if part.inline_data and part.inline_data.mime_type.startswith("image/"):
                        img_filename = f"{uuid.uuid4()}.png"
                        img_path = os.path.join(images_dir, img_filename)
                        with open(img_path, "wb") as f:
                            f.write(part.inline_data.data)
                        image_urls.append(f"/generated_images/{img_filename}")

        return {"image_urls": image_urls}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))