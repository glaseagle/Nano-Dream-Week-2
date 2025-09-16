'use server';

export async function generateImage(prompt: string): Promise<{ success: boolean; imageUrl?: string; error?: string }> {
  if (!prompt.trim()) {
    return { success: false, error: 'Prompt cannot be empty.' };
  }

  const replicateProxy = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
  const authToken = ""; // Auth token is optional per docs
  
  const data = {
    model: "black-forest-labs/flux-schnell",
    input: {
      prompt: prompt,
    },
  };

  const fetchOptions = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      'Authorization': `Bearer ${authToken}`,
    },
    body: JSON.stringify(data),
  };

  try {
    const response = await fetch(replicateProxy, fetchOptions);
    if (!response.ok) {
      const errorText = await response.text();
      console.error('Proxy Error:', errorText);
      return { success: false, error: `The image generation service returned an error: ${response.status} ${response.statusText}. ${errorText}` };
    }

    const prediction = await response.json();

    if (prediction.error) {
      console.error('Replicate Error:', prediction.error);
      return { success: false, error: `Image generation failed: ${prediction.error}` };
    }
    
    // The user's provided code expects the output in `proxy_said.output[0]`
    const imageUrl = prediction.output?.[0];

    if (imageUrl) {
      return { success: true, imageUrl: imageUrl };
    } else {
      console.error('Invalid response from proxy:', prediction);
      return { success: false, error: 'Image generation failed to return a valid URL.' };
    }
  } catch (error) {
    console.error('Error generating image:', error);
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during fetch.';
    return { success: false, error: `Failed to generate image: ${errorMessage}` };
  }
}
