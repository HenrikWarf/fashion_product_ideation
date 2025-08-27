// Edit and Recreate Product Image
const editRecreateForm = document.getElementById('edit-recreate-form');
const editRecreatePromptInput = document.getElementById('edit-recreate-prompt');
const editRecreateImageUpload = document.getElementById('edit-recreate-image-upload');
const editRecreateStatus = document.getElementById('edit-recreate-status');
const editRecreateImagePreview = document.getElementById('edit-recreate-image-preview');
const editRecreateOutput = document.getElementById('edit-recreate-output');

editRecreateForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const file = editRecreateImageUpload.files[0];
    const prompt = editRecreatePromptInput.value.trim();

    if (!file) {
        editRecreateStatus.innerHTML = '<div class="alert alert-warning">Please select an image to upload.</div>';
        return;
    }

    editRecreateStatus.innerHTML = '<div class="alert alert-info">Processing image and generating new image...</div>';
    
    const formData = new FormData();
    formData.append('file', file);
    if (prompt) {
        formData.append('prompt', prompt);
    }

    try {
        const response = await fetch('/creative-studio/edit-and-recreate-image', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to edit and recreate image.');
        }

        const data = await response.json();
        const imageUrls = data.image_urls;
        if (imageUrls && imageUrls.length > 0) {
            editRecreateOutput.innerHTML = ''; // Clear previous images
            const imageGrid = document.createElement('div');
            imageGrid.className = 'row image-container';
            imageUrls.forEach(url => {
                const col = document.createElement('div');
                col.className = 'col-md-4 mb-4';
                const img = document.createElement('img');
                img.src = url;
                img.className = 'img-fluid generated-image';
                img.style.cursor = 'pointer';
                col.appendChild(img);
                imageGrid.appendChild(col);
            });
            editRecreateOutput.appendChild(imageGrid);
            editRecreateStatus.innerHTML = '<div class="alert alert-success">Image recreated successfully!</div>';
        } else {
            editRecreateStatus.innerHTML = '<div class="alert alert-warning">Could not recreate image.</div>';
        }
    } catch (error) {
        console.error('Error editing and recreating image:', error);
        editRecreateStatus.innerHTML = `<div class="alert alert-danger">Error: ${error.message}</div>`;
    }
});