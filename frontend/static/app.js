let analysisResult = null; // Global variable to store analysis
let generatedIdeas = []; // Global variable to store generated ideas

// Modal elements - will be initialized when DOM is ready
let modal, modalImg, closeBtn;

// Initialize modal when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM loaded, initializing modal...');
    
    modal = document.getElementById('image-modal');
    modalImg = document.getElementById('modal-image');
    closeBtn = document.querySelector('.close');

    console.log('Modal elements found:', { modal, modalImg, closeBtn });

    if(closeBtn) {
        closeBtn.addEventListener('click', closeModal);
        console.log('Close button event listener added');
    } else {
        console.error('Close button not found');
    }

    // Close modal when clicking outside of it
    window.addEventListener('click', function(event) {
        if (event.target === modal) {
            closeModal();
        }
    });

    // Close modal when pressing Escape key
    document.addEventListener('keydown', function(event) {
        if (event.key === 'Escape' && modal && modal.style.display === 'block') {
            closeModal();
        }
    });

    console.log('Modal initialization complete');
});

function openModal(src) {
    console.log('openModal called with src:', src);
    console.log('modal element:', modal);
    console.log('modalImg element:', modalImg);
    
    if(modal && modalImg) {
        modal.style.display = 'block';
        modalImg.src = src;
        console.log('Modal opened successfully');
    } else {
        console.error('Modal elements not found:', { modal, modalImg });
    }
}

function closeModal() {
    if(modal) {
        modal.style.display = 'none';
    }
}

const loadingSpinner = {
    create: function() {
        const spinner = document.createElement('div');
        spinner.className = 'loader ml-3';
        return spinner;
    }
};

document.getElementById('file-input').addEventListener('change', function() {
    const fileName = this.files[0] ? this.files[0].name : 'No file chosen';
    document.getElementById('file-name').textContent = fileName;
});

document.getElementById('upload-form').addEventListener('submit', function(event) {
    event.preventDefault();

    const fileInput = document.getElementById('file-input');
    const file = fileInput.files[0];
    const analysisOutput = document.getElementById('analysis-output');
    const analysisTableContainer = analysisOutput.querySelector('.card-body');

    if (!file) {
        alert('Please select a PDF file to analyze.');
        return;
    }

    analysisOutput.style.display = 'block';
    const spinner = loadingSpinner.create();
    analysisTableContainer.innerHTML = '';
    analysisTableContainer.appendChild(spinner);

    const formData = new FormData();
    formData.append('file', file);

    fetch('/api/analyze', {
        method: 'POST',
        body: formData
    })
    .then(response => {
        if (!response.ok) {
            return response.json().then(err => { throw new Error(err.detail) });
        }
        return response.json();
    })
    .then(data => {
        let rawAnalysis = data.analysis;
        let trends = [];

        if (rawAnalysis.trend_analysis && Array.isArray(rawAnalysis.trend_analysis)) {
            trends = rawAnalysis.trend_analysis;
            analysisResult = rawAnalysis; // It's already in the expected format
        } else if (typeof rawAnalysis === 'object' && rawAnalysis !== null && rawAnalysis['Style name']) {
            // It's a single trend object.
            trends = [rawAnalysis];
            // Normalize analysisResult for consistency elsewhere in the app
            analysisResult = { trend_analysis: trends };
        }
        
        analysisTableContainer.innerHTML = '';

        if (trends.length > 0) {
            let accordionHtml = '<div class="accordion" id="trends-accordion">';
            trends.forEach((trend, index) => {
                let detailsHtml = '';
                for (const key in trend) {
                    if (key !== 'Style name') {
                        let value = trend[key];
                        if (Array.isArray(value)) {
                            value = '<ul>' + value.map(item => `<li>${item}</li>`).join('') + '</ul>';
                        }
                        detailsHtml += `<p><strong>${key.replace(/_/g, ' ')}:</strong> ${value}</p>`;
                    }
                }

                accordionHtml += `
                    <div class="card">
                        <div class="card-header" id="trend-heading-${index}">
                            <h2 class="mb-0">
                                <button class="btn btn-link btn-block text-left" type="button" data-toggle="collapse" data-target="#trend-collapse-${index}" aria-expanded="true" aria-controls="trend-collapse-${index}">
                                    ${trend['Style name']}
                                </button>
                            </h2>
                        </div>
                        <div id="trend-collapse-${index}" class="collapse" aria-labelledby="trend-heading-${index}" data-parent="#trends-accordion">
                            <div class="card-body">
                                ${detailsHtml}
                                <div class="mt-4">
                                    <h5 class="text-center mb-4">Generate Product Ideas</h5>
                                    <p>Use the trend analysis to generate new product ideas. You can add your own instructions below to guide the generation process.</p>
                                    <div class="form-group">
                                        <label for="user-instructions-${index}">Your Instructions:</label>
                                        <textarea class="form-control" id="user-instructions-${index}" rows="3" placeholder="e.g., 'Focus on outerwear', 'Create a dress for a summer collection'"></textarea>
                                    </div>
                                    <button class="btn btn-primary generate-ideas-btn-per-trend" data-trend-index="${index}">Generate Ideas</button>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            });
            accordionHtml += '</div>';
            analysisTableContainer.innerHTML = accordionHtml;
        } else {
            analysisTableContainer.innerHTML = '<div class="alert alert-warning" role="alert">Could not find trend analysis data in the response.</div>';
        }
    })
    .catch(error => {
        console.error('Error analyzing report:', error);
        analysisTableContainer.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
    });
});

document.getElementById('analysis-output').addEventListener('click', function(event) {
    if (event.target.classList.contains('generate-ideas-btn-per-trend')) {
        const trendIndex = event.target.getAttribute('data-trend-index');
        const trend = analysisResult.trend_analysis[trendIndex];
        const userInstructions = document.getElementById(`user-instructions-${trendIndex}`).value;
        const ideasOutput = document.getElementById('ideas-output');
        const button = event.target;

        if (!trend) {
            alert('Could not find trend data.');
            return;
        }

        const spinner = loadingSpinner.create();
        button.insertAdjacentElement('afterend', spinner);

        fetch('/api/generate_ideas', { // Reusing the existing endpoint
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                analysis: { trend_analysis: [trend] }, // Send only the selected trend
                instructions: userInstructions
            })
        })
        .then(response => {
            if (!response.ok) {
                return response.json().then(err => { throw new Error(err.detail) });
            }
            return response.json();
        })
        .then(data => {
            generatedIdeas = data.ideas;
            renderIdeas();
        })
        .catch(error => {
            console.error('Error generating ideas:', error);
            ideasOutput.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
        })
        .finally(() => {
            spinner.remove();
        });
    }
});

function renderIdeas() {
    const ideasOutput = document.getElementById('ideas-output');
    ideasOutput.innerHTML = ''; // Clear previous ideas
    const header = document.createElement('h2');
    header.classList.add('text-center', 'mb-4');
    header.textContent = 'Generated Ideas';
    ideasOutput.appendChild(header);

    generatedIdeas.forEach((idea, index) => {
        const ideaElement = document.createElement('div');
        ideaElement.classList.add('card', 'mt-3');
        const accordionId = `accordion-${index}`;
        const briefAccordionId = `brief-accordion-${index}`;

        let briefDetailsHtml = '';
        if (idea.product_brief) {
            for (const key in idea.product_brief) {
                let value = idea.product_brief[key];
                if (Array.isArray(value)) {
                    value = '<ul>' + value.map(item => `<li>${item}</li>`).join('') + '</ul>';
                }
                briefDetailsHtml += `<p><strong>${key.replace(/_/g, ' ')}:</strong> ${value}</p>`;
            }
        }

        ideaElement.innerHTML = `
            <div class="card-body">
                <h5 class="card-title">${idea.name}</h5>
                <p class="card-text">${idea.description}</p>
                <div class="accordion" id="${briefAccordionId}">
                    <div class="card">
                        <div class="card-header" id="brief-heading-${index}">
                            <h2 class="mb-0">
                                <button class="btn btn-link btn-block text-left" type="button" data-toggle="collapse" data-target="#brief-collapse-${index}" aria-expanded="true" aria-controls="brief-collapse-${index}">
                                    Product Brief
                                </button>
                            </h2>
                        </div>
                        <div id="brief-collapse-${index}" class="collapse" aria-labelledby="brief-heading-${index}" data-parent="#${briefAccordionId}">
                            <div class="card-body">
                                ${briefDetailsHtml}
                            </div>
                        </div>
                    </div>
                </div>
                <div class="accordion mt-2" id="${accordionId}">
                    <div class="card">
                        <div class="card-header" id="heading-${index}">
                            <h2 class="mb-0">
                                <button class="btn btn-link btn-block text-left" type="button" data-toggle="collapse" data-target="#collapse-${index}" aria-expanded="true" aria-controls="collapse-${index}">
                                    Show Prompt
                                </button>
                            </h2>
                        </div>
                        <div id="collapse-${index}" class="collapse" aria-labelledby="heading-${index}" data-parent="#${accordionId}">
                            <div class="card-body">
                                ${idea.base_image_prompt}
                            </div>
                        </div>
                    </div>
                </div>
                <div class="row image-container mt-3">
                    ${idea.images.map(image_path => `
                        <div class="col-md-4">
                            <img src="${image_path}" class="img-fluid generated-image" style="cursor: pointer;">
                        </div>
                    `).join('')}
                </div>
                <div class="mt-3 edit-container">
                    <button class="btn btn-secondary mt-2 edit-idea-btn" data-idea-index="${index}">Generate Edit Suggestions</button>
                </div>
            </div>
        `;
        ideasOutput.appendChild(ideaElement);
    });
}

document.getElementById('ideas-output').addEventListener('click', function(event) {
    if (event.target.classList.contains('edit-idea-btn')) {
        const ideaIndex = event.target.getAttribute('data-idea-index');
        const idea = generatedIdeas[ideaIndex];
        const editContainer = event.target.closest('.edit-container');
        const button = event.target;

        const spinner = loadingSpinner.create();
        button.insertAdjacentElement('afterend', spinner);

        // Fetch suggestions and render the edit form
        fetch('/api/get_edit_suggestions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ analysis: analysisResult, instructions: '' })
        })
        .then(response => response.json())
        .then(data => {
            console.log('Suggestions:', data.suggestions);
            renderEditForm(editContainer, idea, ideaIndex, data.suggestions);
        })
        .catch(error => {
            console.error('Error fetching edit suggestions:', error);
            editContainer.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
        })
        .finally(() => {
            spinner.remove();
        });
    } else if (event.target.classList.contains('generated-image')) {
        console.log('Image clicked:', event.target);
        console.log('Image src:', event.target.src);
        openModal(event.target.src);
    } else if (event.target.classList.contains('submit-edit-btn')) {
        const ideaIndex = event.target.getAttribute('data-idea-index');
        const idea = generatedIdeas[ideaIndex];
        const instructions = document.getElementById(`edit-instructions-${ideaIndex}`).value;
        const imageContainer = event.target.closest('.card-body').querySelector('.image-container');
        const button = event.target;

        const selectedOptions = {};
        const editContainer = event.target.closest('.edit-container');
        editContainer.querySelectorAll('input[type=checkbox]:checked').forEach(input => {
            const key = input.id.split('-')[0];
            if (!selectedOptions[key]) {
                selectedOptions[key] = [];
            }
            selectedOptions[key].push(input.value);
        });

        const spinner = loadingSpinner.create();
        button.insertAdjacentElement('afterend', spinner);

        fetch('/api/edit_idea', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                idea: idea,
                instructions: instructions,
                selected_options: selectedOptions
            })
        })
        .then(response => response.json())
        .then(data => {
            generatedIdeas[ideaIndex] = data.idea;
            renderIdeas();
        })
        .catch(error => {
            console.error('Error editing idea:', error);
            imageContainer.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
        })
        .finally(() => {
            spinner.remove();
        });
    }
});

function renderEditForm(container, idea, ideaIndex, suggestions) {
    let formHtml = '<hr><h5 class="mt-4 mb-3">Edit Idea</h5>';

    for (const key in suggestions) {
        if (suggestions.hasOwnProperty(key) && Array.isArray(suggestions[key])) {
            const title = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
            
            formHtml += `
                <div class="card mb-3">
                    <div class="card-header">
                        <strong>${title}</strong>
                    </div>
                    <div class="card-body">
            `;

            suggestions[key].forEach((group, groupIndex) => {
                formHtml += `
                    <div class="mb-3">
                        <h6>${group.group}</h6>
                        <p class="text-muted">${group.rationale}</p>
                        <div class="row">
                `;
                if (Array.isArray(group.suggestions)) {
                    group.suggestions.forEach((option, optionIndex) => {
                        formHtml += `
                            <div class="col-md-6">
                                <div class="form-check">
                                    <input class="form-check-input" type="checkbox" id="${key}-${ideaIndex}-${groupIndex}-${optionIndex}" value="${option}">
                                    <label class="form-check-label" for="${key}-${ideaIndex}-${groupIndex}-${optionIndex}">${option}</label>
                                </div>
                            </div>
                        `;
                    });
                }
                formHtml += '</div></div>';
                if (groupIndex < suggestions[key].length - 1) {
                    formHtml += '<hr>';
                }
            });

            formHtml += '</div></div>';
        }
    }

    formHtml += `
        <div class="form-group mt-3">
            <label for="edit-instructions-${ideaIndex}">Additional Instructions:</label>
            <textarea class="form-control" id="edit-instructions-${ideaIndex}" rows="2" placeholder="e.g., 'Make the dress blue', 'Add a collar'"></textarea>
        </div>
        <button class="btn btn-primary mt-2 submit-edit-btn" data-idea-index="${ideaIndex}">Submit Changes</button>
    `;

    container.innerHTML = formHtml;
}
