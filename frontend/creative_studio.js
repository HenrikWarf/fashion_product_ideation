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