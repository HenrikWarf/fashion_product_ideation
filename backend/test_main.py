import sys
import os

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

def test_read_main():
    response = client.get("/")
    assert response.status_code == 200
    assert '<h1 class="text-center mb-5"><b>Fashion Product Ideation</b></h1>' in response.text

def test_edit_and_recreate_image():
    # Create a dummy image file
    with open("test_image.png", "wb") as f:
        f.write(b"test image data")

    with open("test_image.png", "rb") as f:
        response = client.post(
            "/creative-studio/edit-and-recreate-image",
            files={"file": ("test_image.png", f, "image/png")},
            data={"prompt": "test prompt"}
        )

    os.remove("test_image.png")

    assert response.status_code == 200
    assert "image_urls" in response.json()