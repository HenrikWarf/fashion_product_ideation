import asyncio
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
import os
import shutil
from dotenv import load_dotenv
import google.generativeai as genai
import vertexai
from vertexai.preview.vision_models import ImageGenerationModel
import json
from pydantic import BaseModel
from typing import List, Dict
from io import BytesIO
from PIL import Image
import uuid

load_dotenv()

app = FastAPI()

# Mount the frontend directory to serve static files
app.mount("/static", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "../frontend")), name="static")

# Import storage manager
from .storage import storage_manager

from .creative_studio import creative_studio_router
from .edit_and_recreate import edit_and_recreate_router
app.include_router(creative_studio_router, prefix="/creative-studio")
app.include_router(edit_and_recreate_router, prefix="/creative-studio")

class IdeationRequest(BaseModel):
    analysis: Dict
    instructions: str

class EditIdeaRequest(BaseModel):
    idea: Dict
    instructions: str
    selected_options: Dict

def parse_json_from_response(response_text):
    try:
        return json.loads(response_text)
    except json.JSONDecodeError:
        if "```json" in response_text:
            json_string = response_text.split("```json")[1].split("```")[0]
            return json.loads(json_string)
        else:
            raise ValueError("Could not parse JSON from model response.")

@app.get("/", response_class=HTMLResponse)
async def read_root():
    with open(os.path.join(os.path.dirname(__file__), "../frontend/index.html")) as f:
        return HTMLResponse(content=f.read(), status_code=200)

@app.get("/archive", response_class=HTMLResponse)
async def get_archive_page():
    with open(os.path.join(os.path.dirname(__file__), "../frontend/archive.html")) as f:
        return HTMLResponse(content=f.read(), status_code=200)

@app.get("/creative-studio", response_class=HTMLResponse)
async def get_creative_studio_page():
    with open(os.path.join(os.path.dirname(__file__), "../frontend/creative_studio.html")) as f:
        return HTMLResponse(content=f.read(), status_code=200)

@app.get("/trend-analysis-idea", response_class=HTMLResponse)
async def get_trend_analysis_idea_page():
    with open(os.path.join(os.path.dirname(__file__), "../frontend/trend_analysis_idea.html")) as f:
        return HTMLResponse(content=f.read(), status_code=200)

@app.get("/api/get_generated_images")
async def get_generated_images():
    try:
        return storage_manager.list_images()
    except Exception as e:
        print(f"Error listing images: {e}")
        return []



@app.post("/api/analyze")
async def analyze_report(file: UploadFile = File(...)):
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GOOGLE_API_KEY not found in .env file")

    genai.configure(api_key=api_key)

    upload_dir = "uploads"
    os.makedirs(upload_dir, exist_ok=True)
    file_path = os.path.join(upload_dir, file.filename)
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        pdf_file = genai.upload_file(path=file_path, display_name=file.filename)
        model = genai.GenerativeModel(model_name="gemini-2.5-pro")
        prompt = """
You are a fashion trend analyst. 
Your task is to analyze the provided trend report and extract information about all trends you find. 
Please return the information in a structured JSON format.

The data points to extract for each trend are:
- "Style name": A name that captures the type of product.
- "Trend": A description of the trend in a few short sentences.
- "Sources": Trend sources, if mentioned in the trend document (brands, social media, influencers, traditional media, etc.).
- "Drop date": The date when the supplier needs to have delivered the order. If not mentioned, use "N/A". (Make sure it is drop date and not just any date you can find).
- "Category": The category of the garment (e.g., Woven, Heavy Knit, Light Knit).
- "Garmet Group": The group of the garment (e.g., Outerwear, Sweater, T-shirt, Top, Dress, Trousers, Skirt).
- "Quantity": The quantity in number of pieces. If not mentioned, use "N/A".
- "Fabrication": Materials and qualities that match the trend and target price, based on text and images. Provide a few options if possible.
- "Relevant Colour(s)": Colors that match the trend, based on text and images. Provide a few options if possible.
- "Design details": Relevant details worth mentioning to capture the trend.
- "Value driver": The most important feature or unique selling proposition of the product.
- "Ticket price": The ticket price. If not mentioned, use "N/a".
- "Target IMU": The target Initial Markup. If not mentioned, use "N/A".
- "Target Cost": The target cost. If not mentioned, use "N/A".

Please provide the output as a single JSON object with a key "trend_analysis". The value of this key should be an array of objects, where each object represents a single trend you identified. If you only find one trend, the array should still contain that one trend object.
"""
        response = model.generate_content([pdf_file, prompt])

        print(f"Gemini analysis response: {response.text}")

        analysis_json = parse_json_from_response(response.text)

        return {"analysis": analysis_json}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/generate_ideas")
async def generate_ideas(request: IdeationRequest):
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GOOGLE_API_KEY not found in .env file")

    genai.configure(api_key=api_key)

    text_prompt = f"""
    You are a fashion designer at H&M. H&M targets the Fashion Aspirer, the 20% most fashion 
    interested in a population. The style of H&M is contemporary and fashionable, true to 
    market specific tastes but avoiding overly ethnic inspired design and aesthetic expressions.

    Based on the following trend analysis and user instructions, generate 3 unique product ideas.

    **Trend Analysis:**
    {json.dumps(request.analysis, indent=2)}

    **User Instructions:**
    {request.instructions}

    For each idea, provide a name, a description, a detailed "base_image_prompt", and a "product_brief".
    The "base_image_prompt" must include the phrase "fashion studio shot against a white background".
    The "product_brief" should be a JSON object with specific details for the product idea, including "style_name", 
    "category", "fabrication", "relevant_colors", and "design_details".
    Return the output as a JSON array of 3 objects, each with the keys: "name", 
    "description", "base_image_prompt", and "product_brief".
    """

    try:
        text_model = genai.GenerativeModel(model_name="gemini-2.5-pro")
        text_response = text_model.generate_content(text_prompt)
        print(f"Gemini ideas response: {text_response.text}")
        ideas_json = parse_json_from_response(text_response.text)

        image_model = ImageGenerationModel.from_pretrained("imagen-4.0-generate-preview-06-06")
        generated_ideas = []

        semaphore = asyncio.Semaphore(3)  # Limit to 3 concurrent requests

        async def generate_and_save_image(prompt, view):
            async with semaphore:
                full_prompt = f"{prompt} {view} view"
                print(f"Generating {view} image with prompt: {full_prompt}")
                response = image_model.generate_images(prompt=full_prompt)
                img_filename = f"{uuid.uuid4()}.png"
                
                # Save temporarily to local file
                temp_path = f"/tmp/{img_filename}"
                response[0].save(location=temp_path)
                
                # Upload to Cloud Storage
                image_url = storage_manager.upload_image_from_path(temp_path, img_filename)
                
                # Clean up temporary file
                os.remove(temp_path)
                
                return image_url

        for idea in ideas_json:
            tasks = []
            base_prompt = idea['base_image_prompt']
            for view in ["front", "back", "side"]:
                tasks.append(generate_and_save_image(base_prompt, view))
            
            image_paths = await asyncio.gather(*tasks)
            
            generated_ideas.append({
                "name": idea["name"],
                "description": idea["description"],
                "base_image_prompt": base_prompt,
                "product_brief": idea["product_brief"],
                "images": image_paths
            })

        return {"ideas": generated_ideas}

    except Exception as e:
        print(f"Error in generate_ideas: {e}")
        raise HTTPException(status_code=500, detail=f"An error occurred during idea generation: {e}")

@app.post("/api/edit_idea")
async def edit_idea(request: EditIdeaRequest):
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GOOGLE_API_KEY not found in .env file")

    genai.configure(api_key=api_key)

    edit_prompt = f"""
    You are a fashion designer. Your task is to redesign a product based on new instructions.

    **Original Product Idea:**
    {json.dumps(request.idea, indent=2)}

    **New Instructions:**
    {request.instructions}

    **Selected Options:**
    {json.dumps(request.selected_options, indent=2)}

    Based on the original idea, the new instructions, and the selected options, generate a new product idea with a name, a description, a detailed "base_image_prompt", and a "product_brief".
    The "base_image_prompt" must include the phrase "fashion studio shot against a white background".
    The "product_brief" should be a JSON object with specific details for the new product idea, including "style_name", "category", "fabrication", "relevant_colors", and "design_details".
    Return the output as a single JSON object with the keys: "name", "description", "base_image_prompt", and "product_brief".
    """

    try:
        text_model = genai.GenerativeModel(model_name="gemini-2.5-pro")
        text_response = text_model.generate_content(edit_prompt)
        new_idea = parse_json_from_response(text_response.text)

        image_model = ImageGenerationModel.from_pretrained("imagen-4.0-generate-preview-06-06")
        image_paths = []

        base_prompt = new_idea['base_image_prompt']
        for view in ["front", "back", "side"]:
            full_prompt = f"{base_prompt} {view} view"
            print(f"Generating {view} image with prompt: {full_prompt}")
            response = image_model.generate_images(prompt=full_prompt)
            img_filename = f"{uuid.uuid4()}.png"
            
            # Save temporarily to local file
            temp_path = f"/tmp/{img_filename}"
            response[0].save(location=temp_path)
            
            # Upload to Cloud Storage
            image_url = storage_manager.upload_image_from_path(temp_path, img_filename)
            
            # Clean up temporary file
            os.remove(temp_path)
            
            image_paths.append(image_url)

        new_idea["images"] = image_paths

        return {"idea": new_idea}

    except Exception as e:
        print(f"Error in edit_idea: {e}")
        raise HTTPException(status_code=500, detail=f"An error occurred during idea editing: {e}")

@app.post("/api/get_edit_suggestions")
async def get_edit_suggestions(request: IdeationRequest):
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GOOGLE_API_KEY not found in .env file")

    genai.configure(api_key=api_key)

    prompt = f"""
    You are a senior fashion designer. Based on the following trend analysis, please suggest alternative 
    product features for a new product idea.

    **Trend Analysis:**
    {json.dumps(request.analysis, indent=2)}

    Provide a list of suggestions for each of the following categories:
    - "suggested_colors"
    - "suggested_fabrication"
    - "suggested_design_details"

    For each category, provide a list of objects. Each object should have the following keys:
    - "group": A name for the group of suggestions (e.g., "Sophisticated Neutrals").
    - "rationale": A brief explanation of the rationale behind the suggestions.
    - "suggestions": A list of specific suggestions (e.g., ["Stone (Pantone 15-4307 TCX)", "Olive Green (Pantone 18-0521 TCX)"]).

    Return the output as a single JSON object with the keys: "suggested_colors", "suggested_fabrication", and "suggested_design_details".
    """

    try:
        model = genai.GenerativeModel(model_name="gemini-2.5-pro")
        response = model.generate_content(prompt)
        suggestions = parse_json_from_response(response.text)
        return {"suggestions": suggestions}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)