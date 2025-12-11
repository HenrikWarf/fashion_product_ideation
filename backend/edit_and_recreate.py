from fastapi import APIRouter, HTTPException, UploadFile, File, Form
import os
import uuid
import google.generativeai as genai
from google.generativeai.types import HarmCategory, HarmBlockThreshold
from typing import List
from dotenv import load_dotenv

# Import storage manager
from .storage import storage_manager

load_dotenv()
api_key = os.environ.get("GOOGLE_API_KEY")
if not api_key:
    raise ValueError("GOOGLE_API_KEY not found in .env file")
genai.configure(api_key=api_key)

edit_and_recreate_router = APIRouter()

@edit_and_recreate_router.post("/edit-and-recreate-image")
async def edit_and_recreate_image(file: UploadFile = File(...), prompt: str = Form(...)):
    try:
        image_bytes = await file.read()

        model = genai.GenerativeModel("gemini-2.5-flash-image-preview")

        image_part = {
            "mime_type": file.content_type,
            "data": image_bytes
        }

        contents = [image_part, prompt]

        generation_config = genai.types.GenerationConfig(
            temperature=1,
            top_p=0.95,
            max_output_tokens=8192,
        )

        safety_settings = {
            HarmCategory.HARM_CATEGORY_HATE_SPEECH: HarmBlockThreshold.BLOCK_NONE,
            HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT: HarmBlockThreshold.BLOCK_NONE,
            HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT: HarmBlockThreshold.BLOCK_NONE,
            HarmCategory.HARM_CATEGORY_HARASSMENT: HarmBlockThreshold.BLOCK_NONE,
        }

        image_urls = []

        response = model.generate_content(
            contents,
            generation_config=generation_config,
            safety_settings=safety_settings,
            stream=True,
        )

        for chunk in response:
            for part in chunk.parts:
                if part.inline_data:
                    img_filename = f"{uuid.uuid4()}.png"
                    
                    # Save temporarily to local file
                    temp_path = f"/tmp/{img_filename}"
                    with open(temp_path, "wb") as f:
                        f.write(part.inline_data.data)
                    
                    # Upload to Cloud Storage
                    image_url = storage_manager.upload_image_from_path(temp_path, img_filename)
                    
                    # Clean up temporary file
                    os.remove(temp_path)
                    
                    image_urls.append(image_url)

        if not image_urls:
            try:
                full_response_text = "".join([chunk.text for chunk in response])
                print(f"No image generated. Full response: {full_response_text}")
            except Exception:
                print("No image generated and failed to get response text.")

        return {"image_urls": image_urls}

    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"Error in edit_and_recreate_image: {e}")
        raise HTTPException(status_code=500, detail=str(e))