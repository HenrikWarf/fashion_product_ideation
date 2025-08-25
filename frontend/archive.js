document.addEventListener('DOMContentLoaded', function() {
    const imageGallery = document.getElementById('image-gallery');
    const modal = document.getElementById('image-modal');
    const modalImg = document.getElementById('modal-image');
    const closeBtn = document.querySelector('.close');

    function openModal(src) {
        modal.style.display = 'block';
        modalImg.src = src;
    }

    function closeModal() {
        modal.style.display = 'none';
    }

    closeBtn.addEventListener('click', closeModal);

    window.addEventListener('click', function(event) {
        if (event.target === modal) {
            closeModal();
        }
    });

    fetch('/api/get_generated_images')
        .then(response => {
            if (!response.ok) {
                throw new Error('Failed to fetch images.');
            }
            return response.json();
        })
        .then(images => {
            if (images.length === 0) {
                imageGallery.innerHTML = '<p class="text-center">No generated images found.</p>';
                return;
            }

            images.forEach(imagePath => {
                const imgContainer = document.createElement('div');
                imgContainer.className = 'img-container';
                
                const img = document.createElement('img');
                img.src = imagePath;
                img.className = 'img-fluid';
                
                imgContainer.addEventListener('click', function() {
                    openModal(img.src);
                });

                imgContainer.appendChild(img);
                imageGallery.appendChild(imgContainer);
            });
        })
        .catch(error => {
            console.error('Error fetching images:', error);
            imageGallery.innerHTML = `<div class="alert alert-danger" role="alert">${error.message}</div>`;
        });
});