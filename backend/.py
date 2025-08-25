from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
import os
import shutil
from dotenv import load_dotenv
import google.generativeai as genai
import json

load_dotenv()

app = FastAPI()

# Mount the frontend directory to serve static files
app.mount("/static", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "../frontend")), name="static")

@app.get("/", response_class=HTMLResponse)
async def read_root():
    with open(os.path.join(os.path.dirname(__file__), "../frontend/index.html")) as f:
        return HTMLResponse(content=f.read(), status_code=200)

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
        model = genai.GenerativeModel(model_name="gemini-1.5-flash")
        prompt = """
You are a fashion trend analyst. Your task is to analyze the provided trend report and extract the following information. Please return the information in a structured JSON format.

The data points to extract are:
- "Style name": A name that captures the type of product.
- "Trend": A description of the trend in a few short sentences.
- "Sources": Trend sources, if mentioned in the trend document (brands, social media, influencers, traditional media, etc.).
- "Drop date": The date when the supplier needs to have delivered the order. If not mentioned, use "N/A".
- "Category": The category of the garment (e.g., Woven, Heavy Knit, Light Knit).
- "Garmet Group": The group of the garment (e.g., Outerwear, Sweater, T-shirt, Top, Dress, Trousers, Skirt).
- "Quantity": The quantity in number of pieces. If not mentioned, use "N/A".
- "Fabrication": Materials and qualities that match the trend and target price, based on text and images. Provide a few options if possible.
- "Relevant Colour(s)": Colors that match the trend, based on text and images. Provide a few options if possible.
- "Design details": Relevant details worth mentioning to capture the trend.
- "Value driver": The most important feature or unique selling proposition of the product.
- "Ticket price": The ticket price. If not mentioned, use "N/A".
- "Target IMU": The target Initial Markup. If not mentioned, use "N/A".
- "Target Cost": The target cost. If not mentioned, use "N/A".

Please provide the output as a single JSON object with these keys.
"""
        response = model.generate_content([pdf_file, prompt])

        # The response from the model is in markdown format, so I need to extract the json from it
        # The json is between ```json and ```
        json_string = response.text.split("```json")[1].split("```")[0]
        analysis_json = json.loads(json_string)

        return {"analysis": analysis_json}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/hello")
def hello():
    return {"message": "Hello from the backend!"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)