'use server';

export async function transcribeAndExtract(
  base64AudioWithPrefix: string
): Promise<{ success: boolean; prompt?: string; error?: string }> {
  try {
    
    // The user's provided code expects the base64 string without the data URI prefix.
    const base64Audio = base64AudioWithPrefix.split(',')[1];
    
    if (!base64Audio) {
        return { success: false, error: 'Invalid audio data format.' };
    }

    const replicateProxy = "https://itp-ima-replicate-proxy.web.app/api/create_n_get";
    const authToken = ""; // Auth token is optional per docs

    const data = {
        fieldToConvertBase64ToURL: "audio",
        fileFormat: "wav",
        version: "vaibhavs10/incredibly-fast-whisper:3ab86df6c8f54c11309d4d1f930ac292bad43ace52d10c80d87eb258b3c9f79c",
        input: {
            audio: base64Audio,
        },
    };

    const fetchOptions = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            'Authorization': `Bearer ${authToken}`,
            Accept: 'application/json',
        },
        body: JSON.stringify(data),
    };

    const response = await fetch(replicateProxy, fetchOptions);

    if (!response.ok) {
        const errorText = await response.text();
        console.error('Proxy Error for Transcription:', errorText);
        return { success: false, error: `The transcription service returned an error: ${response.status} ${response.statusText}. ${errorText}` };
    }

    const prediction = await response.json();
    
    if (prediction.error) {
      console.error('Replicate Transcription Error:', prediction.error);
      return { success: false, error: `Transcription failed: ${prediction.error}` };
    }
    
    const transcript = prediction.output?.text;

    if (transcript) {
      return { success: true, prompt: transcript.trim() };
    } else {
      console.error('Invalid response from transcription proxy:', prediction);
      return { success: false, error: 'Transcription failed to return valid text.' };
    }

  } catch (error) {
    console.error('Error in transcription flow:', error);
    const errorMessage =
      error instanceof Error ? error.message : 'An unknown error occurred.';
    return { success: false, error: `Failed to transcribe audio: ${errorMessage}` };
  }
}
