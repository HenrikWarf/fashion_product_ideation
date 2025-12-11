# Deployment Guide for Google Cloud Run

This guide explains how to deploy the Fashion Product Ideation application to Google Cloud Run with Cloud Storage integration.

## Prerequisites

1. Google Cloud SDK installed and configured
2. Docker installed
3. A Google Cloud project with the following APIs enabled:
   - Cloud Run API
   - Cloud Storage API
   - Vertex AI API
   - Cloud Build API

## Environment Variables

Create a `.env` file in the `backend` directory with the following variables:

```env
# Google Cloud Configuration
GOOGLE_API_KEY=your_google_api_key_here
GOOGLE_CLOUD_PROJECT_ID=your_project_id_here
GCS_BUCKET_NAME=your_storage_bucket_name_here

# Application Configuration
PORT=8080
```

## Setup Steps

### 1. Create Cloud Storage Bucket

```bash
# Set your project ID
export PROJECT_ID=your_project_id_here
export BUCKET_NAME=your_bucket_name_here

# Create the bucket
gsutil mb -p $PROJECT_ID gs://$BUCKET_NAME

# Make the bucket publicly readable (for image access)
gsutil iam ch allUsers:objectViewer gs://$BUCKET_NAME
```

### 2. Set up Authentication

For local development:
```bash
gcloud auth application-default login
```

For Cloud Run deployment, the service will use the default service account.

### 3. Build and Deploy

```bash
# Set your project ID
export PROJECT_ID=your_project_id_here
export SERVICE_NAME=fashion-ideation-app

# Build the Docker image
docker build -t gcr.io/$PROJECT_ID/$SERVICE_NAME .

# Push to Google Container Registry
docker push gcr.io/$PROJECT_ID/$SERVICE_NAME

# Deploy to Cloud Run
gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_API_KEY=your_api_key,GOOGLE_CLOUD_PROJECT_ID=$PROJECT_ID,GCS_BUCKET_NAME=$BUCKET_NAME" \
  --memory 2Gi \
  --cpu 2 \
  --timeout 900
```

### 4. Alternative: Deploy using Cloud Build

```bash
# Submit build to Cloud Build
gcloud builds submit --tag gcr.io/$PROJECT_ID/$SERVICE_NAME

# Deploy to Cloud Run
gcloud run deploy $SERVICE_NAME \
  --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_API_KEY=your_api_key,GOOGLE_CLOUD_PROJECT_ID=$PROJECT_ID,GCS_BUCKET_NAME=$BUCKET_NAME" \
  --memory 2Gi \
  --cpu 2 \
  --timeout 900
```

## Key Changes Made for Cloud Run

1. **Cloud Storage Integration**: All image storage has been migrated from local filesystem to Google Cloud Storage
2. **Stateless Design**: The application no longer relies on local file storage
3. **Public Access**: Images are stored with public read access for web display
4. **Temporary File Handling**: Images are temporarily saved to `/tmp` before uploading to Cloud Storage

## Architecture

- **Frontend**: Static HTML/CSS/JS served by FastAPI
- **Backend**: FastAPI application running on Cloud Run
- **Storage**: Google Cloud Storage for all generated images
- **AI Services**: Google Vertex AI for image generation and Gemini for text processing

## Monitoring and Logging

```bash
# View logs
gcloud logs read --filter resource.type="cloud_run_revision" --limit 50

# Monitor the service
gcloud run services describe $SERVICE_NAME --region us-central1
```

## Troubleshooting

1. **Permission Issues**: Ensure the Cloud Run service account has Storage Object Admin role
2. **Memory Issues**: Increase memory allocation if image generation fails
3. **Timeout Issues**: Increase timeout for long-running image generation tasks
4. **API Key Issues**: Verify the Google API key has access to Vertex AI and Gemini APIs

## Cost Optimization

- Use Cloud Run's auto-scaling to handle traffic spikes
- Consider using Cloud Storage lifecycle policies to archive old images
- Monitor usage and adjust resource allocation as needed
