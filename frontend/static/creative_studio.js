$(document).ready(function() {
    $('#generate-form').on('submit', function(event) {
        event.preventDefault();

        const prompt = $('#prompt-input').val();

        if (prompt.trim() === '') {
            alert('Please enter a prompt.');
            return;
        }

        // Display a loading indicator if you have one
        // $('#loading-indicator').show();

        fetch('/creative-studio/generate', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ prompt: prompt })
        })
        .then(response => response.json())
        .then(data => {
            // Hide loading indicator
            // $('#loading-indicator').hide();

            if (data.error) {
                alert('Error generating image: ' + data.error);
                return;
            }

            // Clear previous images
            $('#generated-images').empty();

            // Display the new image
            const imageUrl = data.image_url;
            const imageCard = `
                <div class="card">
                    <img src="${imageUrl}" class="card-img-top" alt="Generated Image">
                </div>
            `;
            $('#generated-images').append(imageCard);
        })
        .catch(error => {
            // Hide loading indicator
            // $('#loading-indicator').hide();
            console.error('Error:', error);
            alert('An unexpected error occurred. Please try again.');
        });
    });
});
