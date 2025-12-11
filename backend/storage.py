import os
from google.cloud import storage
from google.cloud.exceptions import NotFound
import uuid
from typing import List, Optional
from dotenv import load_dotenv

load_dotenv()

class CloudStorageManager:
    def __init__(self):
        self.bucket_name = os.getenv("GCS_BUCKET_NAME")
        if not self.bucket_name:
            raise ValueError("GCS_BUCKET_NAME not found in environment variables")
        
        # Initialize the storage client with explicit credentials
        # For Cloud Run, we'll use the default service account
        self.client = storage.Client()
        self.bucket = self.client.bucket(self.bucket_name)
        
        # Don't check bucket existence at initialization
        # This will be handled when needed
    
    def _ensure_bucket_exists(self):
        """Ensure the bucket exists, create if it doesn't"""
        try:
            if not self.bucket.exists():
                self.bucket.create()
                # Note: We don't make the bucket public due to public access prevention
                # Individual objects will be made public instead
        except Exception as e:
            print(f"Warning: Could not create bucket {self.bucket_name}: {e}")
            # Continue anyway, bucket might already exist
    
    def upload_file(self, file_data: bytes, filename: str, content_type: str = "image/png") -> str:
        """
        Upload a file to Cloud Storage and return a public URL
        """
        self._ensure_bucket_exists()
        blob = self.bucket.blob(f"generated_images/{filename}")
        blob.upload_from_string(file_data, content_type=content_type)
        
        # Return public URL - bucket has public read access via IAM
        return f"https://storage.googleapis.com/{self.bucket_name}/{blob.name}"
    
    def upload_image_from_path(self, local_path: str, filename: Optional[str] = None) -> str:
        """
        Upload an image from local path to Cloud Storage
        """
        self._ensure_bucket_exists()
        if filename is None:
            filename = f"{uuid.uuid4()}.png"
        
        blob = self.bucket.blob(f"generated_images/{filename}")
        blob.upload_from_filename(local_path)
        
        # Return public URL - bucket has public read access via IAM
        return f"https://storage.googleapis.com/{self.bucket_name}/{blob.name}"
    
    def list_images(self) -> List[str]:
        """
        List all images in the generated_images folder
        """
        try:
            self._ensure_bucket_exists()
            blobs = self.client.list_blobs(self.bucket_name, prefix="generated_images/")
            image_urls = []
            
            for blob in blobs:
                if blob.name.lower().endswith(('.png', '.jpg', '.jpeg', '.gif')):
                    # Return public URLs - bucket has public read access via IAM
                    image_urls.append(f"https://storage.googleapis.com/{self.bucket_name}/{blob.name}")
            
            # Sort by creation time (newest first)
            image_urls.sort(key=lambda url: self._get_blob_creation_time(url), reverse=True)
            return image_urls
        except Exception as e:
            print(f"Error listing images: {e}")
            return []
    

    
    def _get_blob_creation_time(self, url: str) -> float:
        """
        Get the creation time of a blob from its URL
        """
        try:
            blob_name = url.split(f"{self.bucket_name}/")[1]
            blob = self.bucket.blob(blob_name)
            blob.reload()
            return blob.time_created.timestamp()
        except:
            return 0.0
    
    def delete_image(self, filename: str) -> bool:
        """
        Delete an image from Cloud Storage
        """
        try:
            self._ensure_bucket_exists()
            blob = self.bucket.blob(f"generated_images/{filename}")
            blob.delete()
            return True
        except NotFound:
            return False

# Global instance
storage_manager = CloudStorageManager()
