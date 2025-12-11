#!/bin/bash

# Deployment script for Fashion Product Ideation App
# Usage: ./deploy.sh [PROJECT_ID] [BUCKET_NAME] [API_KEY]

set -e

# Check if required arguments are provided
if [ $# -lt 3 ]; then
    echo "Usage: $0 <PROJECT_ID> <BUCKET_NAME> <API_KEY>"
    echo "Example: $0 my-project-id my-bucket-name my-api-key"
    exit 1
fi

PROJECT_ID=$1
BUCKET_NAME=$2
API_KEY=$3
SERVICE_NAME="fashion-ideation-app"
REGION="us-central1"

echo "🚀 Starting deployment to Google Cloud Run..."
echo "Project ID: $PROJECT_ID"
echo "Bucket Name: $BUCKET_NAME"
echo "Service Name: $SERVICE_NAME"
echo "Region: $REGION"

# Set the project
echo "📋 Setting project..."
gcloud config set project $PROJECT_ID

# Configure Docker authentication with GCR
echo "🔐 Configuring Docker authentication..."
gcloud auth configure-docker --quiet

# Skip billing check since it's known to be enabled
echo "💰 Billing check skipped - known to be enabled"

# Check and enable required APIs with better error handling
echo "🔧 Checking and enabling required APIs..."

# Function to enable API with error handling
enable_api() {
    local api_name=$1
    local api_display_name=$2
    
    echo "Checking $api_display_name..."
    if gcloud services list --enabled --filter="name:$api_name" --format="value(name)" | grep -q "$api_name"; then
        echo "✅ $api_display_name is already enabled"
    else
        echo "Enabling $api_display_name..."
        if gcloud services enable $api_name; then
            echo "✅ $api_display_name enabled successfully"
        else
            echo "❌ Failed to enable $api_display_name"
            echo "This might be due to insufficient permissions or organization policies."
            echo "Please ensure you have the 'Service Usage Admin' role or contact your administrator."
            return 1
        fi
    fi
}

# Enable APIs one by one
enable_api "run.googleapis.com" "Cloud Run API" || exit 1
enable_api "cloudbuild.googleapis.com" "Cloud Build API" || exit 1
enable_api "storage.googleapis.com" "Cloud Storage API" || exit 1
enable_api "aiplatform.googleapis.com" "Vertex AI API" || exit 1

# Create bucket if it doesn't exist
echo "🪣 Creating/checking Cloud Storage bucket..."
if ! gsutil ls -b gs://$BUCKET_NAME > /dev/null 2>&1; then
    echo "Creating bucket: gs://$BUCKET_NAME"
    gsutil mb -p $PROJECT_ID gs://$BUCKET_NAME
else
    echo "Bucket already exists: gs://$BUCKET_NAME"
fi

# Grant Cloud Run service account access to the bucket
echo "🔐 Granting Cloud Run service account access to bucket..."
SERVICE_ACCOUNT="${PROJECT_ID}-compute@developer.gserviceaccount.com"
gsutil iam ch serviceAccount:$SERVICE_ACCOUNT:objectAdmin gs://$BUCKET_NAME || echo "Warning: Could not grant bucket permissions"

# Build and push the Docker image
echo "🐳 Building and pushing Docker image..."
docker build --platform linux/amd64 -t gcr.io/$PROJECT_ID/$SERVICE_NAME .
docker push gcr.io/$PROJECT_ID/$SERVICE_NAME

# Deploy to Cloud Run
echo "🚀 Deploying to Cloud Run..."
gcloud run deploy $SERVICE_NAME \
    --image gcr.io/$PROJECT_ID/$SERVICE_NAME \
    --platform managed \
    --region $REGION \
    --allow-unauthenticated \
    --set-env-vars "GOOGLE_API_KEY=$API_KEY,GOOGLE_CLOUD_PROJECT_ID=$PROJECT_ID,GCS_BUCKET_NAME=$BUCKET_NAME" \
    --memory 2Gi \
    --cpu 2 \
    --timeout 900

# Get the service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region $REGION --format 'value(status.url)')

echo "✅ Deployment completed successfully!"
echo "🌐 Service URL: $SERVICE_URL"
echo ""
echo "📝 Next steps:"
echo "1. Test the application by visiting: $SERVICE_URL"
echo "2. Monitor logs: gcloud logs read --filter resource.type='cloud_run_revision' --limit 50"
echo "3. View service details: gcloud run services describe $SERVICE_NAME --region $REGION"
