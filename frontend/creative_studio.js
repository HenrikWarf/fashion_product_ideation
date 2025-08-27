document.getElementById('generate-form').addEventListener('submit', function(event) {
    event.preventDefault();

    const promptInput = document.getElementById('prompt-input');
    const negativePromptInput = document.getElementById('negative-prompt-input');
    const aspectRatioSelect = document.getElementById('aspect-ratio-select');
    const designCategorySelect = document.getElementById('design-category-select');
    const fashionDesignStyleSelect = document.getElementById('fashion-design-style-select');
    const texturesMaterialsSelect = document.getElementById('textures-materials-select');
    const seedInput = document.getElementById('seed-input');
    const enhancePromptCheck = document.getElementById('enhance-prompt-check');

    const basePrompt = promptInput.value;
    const designCategory = designCategorySelect.value;
    const fashionDesignStyle = fashionDesignStyleSelect.value;
    const texturesMaterials = texturesMaterialsSelect.value;

    let prompt = basePrompt;
    if (texturesMaterials) {
        prompt = `${texturesMaterials} of ${prompt}`;
    }
    if (fashionDesignStyle) {
        prompt = `${fashionDesignStyle} of ${prompt}`;
    }
    if (designCategory) {
        prompt = `${designCategory} style of ${prompt}`;
    }

    const generatedImages = document.getElementById('generated-images');
    const generateButton = this.querySelector('button[type="submit"]');

    if (!prompt) {
        alert('Please enter a prompt.');
        return;
    }

    // Disable button and show loading state
    generateButton.disabled = true;
    generateButton.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Generating...';

    generatedImages.innerHTML = '';

    const requestBody = {
        prompt: prompt,
        negative_prompt: negativePromptInput.value,
        aspect_ratio: aspectRatioSelect.value,
        seed: seedInput.value ? parseInt(seedInput.value) : null,
        enhance_prompt: enhancePromptCheck.checked
    };

    fetch('/creative-studio/generate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
    })
    .then(response => {
        if (!response.ok) {
            return response.json().then(err => { throw new Error(err.detail) });
        }
        return response.json();
    })
    .then(data => {
        const imageUrls = data.image_urls;
        if (imageUrls && imageUrls.length > 0) {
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
            generatedImages.appendChild(imageGrid);
        } else {
            generatedImages.innerHTML = '<div class="alert alert-warning" role="alert">Could not generate images.</div>';
        }
    })
    .catch(error => {
        console.error('Error generating images:', error);
        generatedImages.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
    })
    .finally(() => {
        // Re-enable button
        generateButton.disabled = false;
        generateButton.textContent = 'Generate Image';
    });
});

// Modal elements
const modal = document.getElementById('image-modal');
const modalImg = document.getElementById('modal-image');
const closeBtn = document.querySelector('.close');

if(closeBtn) {
    closeBtn.addEventListener('click', closeModal);
}

function openModal(src) {
    if(modal && modalImg) {
        modal.style.display = 'block';
        modalImg.src = src;
    }
}

function closeModal() {
    if(modal) {
        modal.style.display = 'none';
    }
}

window.addEventListener('click', function(event) {
    if (event.target === modal) {
        closeModal();
    }
});

document.getElementById('generated-images').addEventListener('click', function(event) {
    if (event.target.classList.contains('generated-image')) {
        openModal(event.target.src);
    }
});

// Guided Fashion Creation
const startGuidedCreationBtn = document.getElementById('start-guided-creation-btn');
const guidedCreationChat = document.getElementById('guided-creation-chat');
const chatBox = document.getElementById('chat-box');
const guidedCreationInput = document.getElementById('guided-creation-input');
const sendGuidedCreationBtn = document.getElementById('send-guided-creation-btn');

let conversationHistory = [];
let questionCount = 0;

startGuidedCreationBtn.addEventListener('click', () => {
    startGuidedCreationBtn.classList.add('d-none');
    guidedCreationChat.classList.remove('d-none');
    showTypingIndicator();
    fetch('/creative-studio/guided-creation/start', { method: 'POST' })
        .then(response => response.json())
        .then(data => {
            addMessageToChat('assistant', data.question);
            conversationHistory.push({ role: 'assistant', content: data.question });
        });
});

sendGuidedCreationBtn.addEventListener('click', handleGuidedCreationResponse);
guidedCreationInput.addEventListener('keypress', function (e) {
    if (e.key === 'Enter') {
        handleGuidedCreationResponse();
    }
});

function handleGuidedCreationResponse() {
    const userResponse = guidedCreationInput.value.trim();
    if (!userResponse) return;

    addMessageToChat('user', userResponse);
    conversationHistory.push({ role: 'user', content: userResponse });
    guidedCreationInput.value = '';
    questionCount++;

    showTypingIndicator();

    if (questionCount >= 20) {
        // Force prompt generation if conversation is too long
        fetch('/creative-studio/guided-creation/generate-prompt', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ history: conversationHistory })
        })
        .then(response => response.json())
        .then(data => {
            document.getElementById('prompt-input').value = data.prompt;
            addMessageToChat('assistant', 'I have generated a prompt for you in the main prompt box. You can edit it and then click "Generate Image".');
            guidedCreationInput.disabled = true;
            sendGuidedCreationBtn.disabled = true;
        });
        return;
    }

    fetch('/creative-studio/guided-creation/evaluate-and-get-next-step', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ history: conversationHistory })
    })
    .then(response => response.json())
    .then(data => {
        if (data.decision === 'CONTINUE') {
            addMessageToChat('assistant', data.question);
            conversationHistory.push({ role: 'assistant', content: data.question });
        } else if (data.decision === 'GENERATE') {
            document.getElementById('prompt-input').value = data.prompt;
            addMessageToChat('assistant', 'I have generated a prompt for you in the main prompt box. You can edit it and then click "Generate Image".');
            guidedCreationInput.disabled = true;
            sendGuidedCreationBtn.disabled = true;
        }
    });
}

function addMessageToChat(sender, message) {
    hideTypingIndicator();
    const messageElement = document.createElement('div');
    messageElement.classList.add('mb-2');
    if (sender === 'assistant') {
        messageElement.innerHTML = `<strong>Assistant:</strong> ${marked.parse(message)}`;
    } else {
        messageElement.innerHTML = `<strong>You:</strong> ${message}`;
    }
    chatBox.appendChild(messageElement);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function showTypingIndicator() {
    const typingIndicator = document.createElement('div');
    typingIndicator.className = 'typing-indicator';
    typingIndicator.innerHTML = '<span></span><span></span><span></span>';
    chatBox.appendChild(typingIndicator);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function hideTypingIndicator() {
    const typingIndicator = chatBox.querySelector('.typing-indicator');
    if (typingIndicator) {
        chatBox.removeChild(typingIndicator);
    }
}

// Image to Prompt
const imageToPromptForm = document.getElementById('image-to-prompt-form');
const imageUploadInput = document.getElementById('image-upload');
const imageToPromptStatus = document.getElementById('image-to-prompt-status');

imageToPromptForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const file = imageUploadInput.files[0];
    if (!file) {
        imageToPromptStatus.innerHTML = '<div class="alert alert-warning">Please select an image to upload.</div>';
        return;
    }

    imageToPromptStatus.innerHTML = '<div class="alert alert-info">Generating prompt from image...</div>';
    
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch('/creative-studio/image-to-prompt', {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || 'Failed to generate prompt from image.');
        }

        const data = await response.json();
        document.getElementById('prompt-input').value = data.prompt;
        imageToPromptStatus.innerHTML = '<div class="alert alert-success">Prompt generated successfully!</div>';
    } catch (error) {
        console.error('Error generating prompt from image:', error);
        imageToPromptStatus.innerHTML = `<div class="alert alert-danger">Error: ${error.message}</div>`;
    }
});

imageUploadInput.addEventListener('change', function() {
    const file = this.files[0];
    const previewImage = document.getElementById('image-to-prompt-preview');
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            previewImage.src = e.target.result;
            previewImage.style.display = 'block';
        };
        reader.readAsDataURL(file);
    } else {
        previewImage.src = '#';
        previewImage.style.display = 'none';
    }
});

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

    if (!prompt) {
        editRecreateStatus.innerHTML = '<div class="alert alert-warning">Please enter a prompt.</div>';
        return;
    }

    editRecreateStatus.innerHTML = '<div class="alert alert-info">Processing image and generating new image...</div>';
    
    const formData = new FormData();
    formData.append('file', file);
    formData.append('prompt', prompt);

    for (var key of formData.entries()) {
        console.log(key[0] + ', ' + key[1]);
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

editRecreateImageUpload.addEventListener('change', function() {
    const file = this.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            editRecreateImagePreview.src = e.target.result;
            editRecreateImagePreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
    } else {
        editRecreateImagePreview.src = '#';
        editRecreateImagePreview.style.display = 'none';
    }
});

document.getElementById('edit-recreate-output').addEventListener('click', function(event) {
    if (event.target.classList.contains('generated-image')) {
        openModal(event.target.src);
    }
});
