# Troubleshooting Deployment Issues

## Common Issues and Solutions

### 1. Permission Denied Errors

#### Error: `PERMISSION_DENIED: Not found or permission denied for service(s): cloudrun.googleapis.com` or `run.googleapis.com`

**Cause**: Insufficient permissions to enable APIs or no billing account associated with the project.

**Solutions**:

1. **Enable Billing**:
   - Visit: https://console.cloud.google.com/billing/projects/YOUR_PROJECT_ID
   - Link a billing account to your project
   - Cloud Run requires a billing account to be enabled

2. **Check IAM Permissions**:
   ```bash
   # Check your current roles
   gcloud projects get-iam-policy YOUR_PROJECT_ID \
     --flatten="bindings[].members" \
     --filter="bindings.members:YOUR_EMAIL" \
     --format="table(bindings.role)"
   ```

3. **Required Roles**:
   - `roles/serviceusage.serviceUsageAdmin` - To enable APIs
   - `roles/run.admin` - To deploy to Cloud Run
   - `roles/storage.admin` - To manage Cloud Storage
   - `roles/aiplatform.admin` - To use Vertex AI

4. **Note**: The Cloud Run API is actually called `run.googleapis.com`, not `cloudrun.googleapis.com`

4. **Add Required Roles** (if you're a project owner):
   ```bash
   gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
     --member="user:YOUR_EMAIL" \
     --role="roles/serviceusage.serviceUsageAdmin"
   ```

### 2. Organization Policy Restrictions

**Error**: `SERVICE_CONFIG_NOT_FOUND_OR_PERMISSION_DENIED`

**Cause**: Organization policies might be preventing API enablement.

**Solutions**:
1. Contact your organization administrator
2. Request permission to enable the required APIs
3. Check organization policy constraints

### 3. Billing Account Issues

**Error**: No billing account associated with project

**Solutions**:
1. **Enable Billing**:
   - Go to Google Cloud Console
   - Navigate to Billing
   - Link a billing account to your project
   - Or create a new billing account

2. **Check Billing Status**:
   ```bash
   gcloud billing accounts list
   gcloud projects describe YOUR_PROJECT_ID --format="value(billingAccountName)"
   ```

### 4. Docker Build Issues

**Error**: Docker build fails

**Solutions**:
1. **Check Docker Installation**:
   ```bash
   docker --version
   docker info
   ```

2. **Authenticate with Google Container Registry**:
   ```bash
   gcloud auth configure-docker
   ```

3. **Check Disk Space**:
   ```bash
   df -h
   ```

### 5. Architecture Compatibility Issues

**Error**: `Container manifest type 'application/vnd.oci.image.index.v1+json' must support amd64/linux`

**Cause**: Docker image was built for ARM64 (Apple Silicon) but Cloud Run requires AMD64/Linux.

**Solutions**:
1. **Build for correct platform**:
   ```bash
   docker build --platform linux/amd64 -t gcr.io/PROJECT_ID/SERVICE_NAME .
   ```

2. **Clean up and rebuild**:
   ```bash
   # Remove old image
   docker rmi gcr.io/PROJECT_ID/SERVICE_NAME
   
   # Build for correct platform
   docker build --platform linux/amd64 -t gcr.io/PROJECT_ID/SERVICE_NAME .
   
   # Push to registry
   docker push gcr.io/PROJECT_ID/SERVICE_NAME
   ```

### 6. Cloud Run Deployment Issues

**Error**: Service deployment fails

**Solutions**:
1. **Check Resource Limits**:
   - Ensure you have sufficient quota for Cloud Run
   - Check CPU and memory limits

2. **Verify Environment Variables**:
   ```bash
   gcloud run services describe SERVICE_NAME --region REGION --format="value(spec.template.spec.containers[0].env[].name,spec.template.spec.containers[0].env[].value)"
   ```

3. **Check Logs**:
   ```bash
   gcloud logs read --filter resource.type="cloud_run_revision" --limit 50
   ```

### 7. Missing Dependencies

**Error**: `ModuleNotFoundError: No module named 'vertexai'` or similar

**Cause**: Required Python packages are missing from requirements.txt

**Solutions**:
1. **Add missing dependencies to requirements.txt**:
   ```txt
   google-cloud-aiplatform  # For vertexai
   google-cloud-storage      # For Cloud Storage
   google-generativeai       # For Gemini
   ```

2. **Rebuild and redeploy**:
   ```bash
   # Remove old image
   docker rmi gcr.io/PROJECT_ID/SERVICE_NAME
   
   # Rebuild with updated requirements
   docker build --platform linux/amd64 -t gcr.io/PROJECT_ID/SERVICE_NAME .
   
   # Push to registry
   docker push gcr.io/PROJECT_ID/SERVICE_NAME
   
   # Redeploy
   gcloud run deploy SERVICE_NAME --image gcr.io/PROJECT_ID/SERVICE_NAME --region REGION
   ```

### 8. Cloud Storage Issues

**Error**: Cannot access or create bucket

**Solutions**:
1. **Check Storage Permissions**:
   ```bash
   gsutil iam get gs://BUCKET_NAME
   ```

2. **Create Bucket Manually**:
   ```bash
   gsutil mb -p PROJECT_ID gs://BUCKET_NAME
   ```

3. **Grant Service Account Permissions**:
   ```bash
   # Get the Cloud Run service account
   gcloud run services describe SERVICE_NAME --region REGION --format="value(spec.template.spec.serviceAccountName)"
   
   # Grant object admin permissions
   gsutil iam ch serviceAccount:SERVICE_ACCOUNT:objectAdmin gs://BUCKET_NAME
   ```

### 9. Public Access Prevention Issues

**Error**: `The member bindings allUsers and allAuthenticatedUsers are not allowed since public access prevention is enforced`

**Cause**: The bucket has public access prevention enabled, which prevents making the entire bucket public.

**Solutions**:
1. **Use Signed URLs** (Recommended):
   - Generate signed URLs for individual objects
   - Set long expiration times (e.g., 10 years)
   - This works with uniform bucket-level access

2. **Disable Public Access Prevention** (Not Recommended):
   ```bash
   gsutil bucket-lock set --retention-period 0 gs://BUCKET_NAME
   ```

### 10. Uniform Bucket-Level Access Issues

**Error**: `Cannot get legacy ACL for an object when uniform bucket-level access is enabled`

**Cause**: The bucket has uniform bucket-level access enabled, which disables legacy ACLs.

**Solutions**:
1. **Use Public URLs with IAM** (Recommended):
   ```python
   # Use direct public URL construction
   public_url = f"https://storage.googleapis.com/{bucket_name}/{blob.name}"
   ```

2. **IAM Permissions**:
   - Grant `allUsers:objectViewer` to the bucket
   - Cloud Run service account has `roles/storage.objectAdmin`
   - This allows public read access without legacy ACLs

3. **Benefits**:
   - No URL expiration
   - Works with uniform bucket-level access
   - Simple and reliable

### 11. Service Account Credential Issues

**Error**: `you need a private key to sign credentials`

**Cause**: Cloud Run's default service account doesn't have a private key for signing URLs.

**Solutions**:
1. **Use Public URLs** (Recommended):
   - Grant public read access via IAM
   - Use direct public URLs instead of signed URLs

2. **Service Account Key** (Alternative):
   - Create a service account with a private key
   - Mount the key in Cloud Run
   - More complex but allows signed URLs

### 12. API Key Issues

**Error**: Invalid API key or insufficient permissions

**Solutions**:
1. **Verify API Key**:
   - Check if the key is valid
   - Ensure it has access to Vertex AI and Gemini APIs

2. **Check API Key Permissions**:
   - Go to Google Cloud Console > APIs & Services > Credentials
   - Verify the API key has the correct restrictions

### 13. Alternative Deployment Methods

If the automated script fails, try manual deployment:

```bash
# 1. Enable APIs manually in Google Cloud Console
# 2. Create bucket manually
gsutil mb -p PROJECT_ID gs://BUCKET_NAME
gsutil iam ch allUsers:objectViewer gs://BUCKET_NAME

# 3. Build and push image
docker build -t gcr.io/PROJECT_ID/SERVICE_NAME .
docker push gcr.io/PROJECT_ID/SERVICE_NAME

# 4. Deploy to Cloud Run
gcloud run deploy SERVICE_NAME \
  --image gcr.io/PROJECT_ID/SERVICE_NAME \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_API_KEY=API_KEY,GOOGLE_CLOUD_PROJECT_ID=PROJECT_ID,GCS_BUCKET_NAME=BUCKET_NAME"
```

## Getting Help

1. **Google Cloud Documentation**: https://cloud.google.com/run/docs
2. **Cloud Run Troubleshooting**: https://cloud.google.com/run/docs/troubleshooting
3. **Service Usage API**: https://cloud.google.com/service-usage/docs
4. **IAM Troubleshooting**: https://cloud.google.com/iam/docs/troubleshooting
