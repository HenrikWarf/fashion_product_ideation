from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import os
import uuid
import asyncio
import vertexai
from vertexai.preview.vision_models import ImageGenerationModel
from typing import Optional

# Initialize Vertex AI
try:
    vertexai.init()
except Exception as e:
    print(f"Vertex AI initialization failed: {e}")


creative_studio_router = APIRouter()

class ImageRequest(BaseModel):
    prompt: str
    negative_prompt: Optional[str] = None
    aspect_ratio: Optional[str] = None
    seed: Optional[int] = None
    enhance_prompt: Optional[bool] = False


@creative_studio_router.post("/generate")
async def generate_images(request: ImageRequest):
    if not request.prompt:
        raise HTTPException(status_code=400, detail="Prompt is required")

    try:
        image_model = ImageGenerationModel.from_pretrained("imagen-4.0-generate-preview-06-06")
        
        images_dir = "frontend/generated_images"
        os.makedirs(images_dir, exist_ok=True)

        async def generate_and_save_image(prompt, negative_prompt, aspect_ratio, seed, enhance_prompt):
            print(f"Generating image with prompt: {prompt}")
            response = image_model.generate_images(
                prompt=prompt,
                negative_prompt=negative_prompt,
                aspect_ratio=aspect_ratio,
                seed=seed,
                # enhance_prompt=enhance_prompt # This parameter does not exist in the SDK
            )
            img_filename = f"{uuid.uuid4()}.png"
            img_path = os.path.join(images_dir, img_filename)
            response[0].save(location=img_path)
            return f"/generated_images/{img_filename}"

        tasks = [generate_and_save_image(request.prompt, request.negative_prompt, request.aspect_ratio, request.seed, request.enhance_prompt) for _ in range(3)]
        
        image_urls = await asyncio.gather(*tasks)
        
        return {"image_urls": image_urls}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))