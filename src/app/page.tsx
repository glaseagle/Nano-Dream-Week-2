'use client';

import React, { useState, useEffect, useRef, useTransition, useCallback } from 'react';
import Image from 'next/image';
import { Cloud, LayoutGrid, List, LoaderCircle, Mic, MicOff, Send, Speech, Trash2, Type, WandSparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { generateImage } from '@/app/actions';
import { transcribeAndExtract } from '@/app/actions-speech';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

type DreamImage = {
  id: string;
  url: string;
  prompt: string;
  refinedPrompt: string;
  position: {
    top: number;
    left: number;
    rotate: number;
  };
};

type LayoutMode = 'collage' | 'timeline';
type InputMode = 'speak' | 'type';
type ListeningState = 'idle' | 'listening' | 'thinking';


export default function NanoDreamPage() {
  const [images, setImages] = useState<DreamImage[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('collage');
  const [inputMode, setInputMode] = useState<InputMode>('speak');
  const [focusedImageId, setFocusedImageId] = useState<string | null>(null);
  
  const [listeningState, setListeningState] = useState<ListeningState>('idle');
  const [typedPrompt, setTypedPrompt] = useState('');
  const [hasMicPermission, setHasMicPermission] = useState<boolean | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [isGenerating, startTransition] = useTransition();
  const { toast } = useToast();

  const handleGenerate = useCallback((prompt: string) => {
    if (!prompt || !prompt.trim()) {
      toast({
        variant: 'destructive',
        title: 'Empty or Invalid Prompt',
        description: 'The transcription was empty or invalid. Please try speaking again.',
      });
      setListeningState('idle');
      return;
    }
    
    setListeningState('thinking');
    setTypedPrompt(prompt); // Show the prompt being generated

    startTransition(async () => {
      const imageResult = await generateImage(prompt);
      
      if (!imageResult.success || !imageResult.imageUrl || !imageResult.imageUrl.startsWith('http')) {
        toast({
          variant: 'destructive',
          title: 'Error Generating Image',
          description: imageResult.error || 'The image could not be created.',
        });
        setListeningState('idle');
        return;
      }
      
      const newImage: DreamImage = {
        id: Date.now().toString(),
        url: imageResult.imageUrl,
        prompt: prompt,
        refinedPrompt: prompt, // Assuming no refinement for now
        position: {
          top: Math.random() * 50 + 10,
          left: Math.random() * 50 + 10,
          rotate: Math.random() * 30 - 15,
        },
      };

      setImages(prev => [...prev, newImage]);
      setFocusedImageId(newImage.id);
      setTypedPrompt('');
      setListeningState('idle');
    });
  }, [toast]);

  const processAudio = useCallback(async () => {
    if (audioChunksRef.current.length === 0) {
      setListeningState('idle');
      return;
    };
    
    setListeningState('thinking'); 
    const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
    audioChunksRef.current = [];

    const reader = new FileReader();
    reader.readAsDataURL(audioBlob);
    reader.onloadend = async () => {
      const base64Audio = reader.result as string;
      const result = await transcribeAndExtract(base64Audio);
      if (result.success && result.prompt) {
        handleGenerate(result.prompt);
      } else {
        toast({
          variant: 'destructive',
          title: 'Transcription Failed',
          description: result.error || 'Could not understand audio. Please try again.',
        });
        setListeningState('idle');
      }
    };
  }, [handleGenerate, toast]);
  
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop(); // This will trigger the 'onstop' event which calls processAudio
    }
    // Clean up the stream tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startRecording = useCallback((stream: MediaStream) => {
    try {
      setListeningState('listening');
      const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = recorder;
      
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = processAudio;
      
      recorder.start(); 

      // Stop recording after 5 seconds
      setTimeout(stopRecording, 5000);

    } catch (err) {
      console.error("Error starting recording:", err);
      toast({
        variant: 'destructive',
        title: 'Microphone Error',
        description: 'Could not start recording. Please check permissions.',
      });
      setListeningState('idle');
    }
  }, [processAudio, toast, stopRecording]);

  const handleToggleListen = useCallback(async () => {
    if (listeningState !== 'idle') {
      if (listeningState === 'listening') {
        stopRecording();
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      console.error('getUserMedia not supported on your browser!');
      toast({
          variant: 'destructive',
          title: 'Unsupported Browser',
          description: 'Your browser does not support the necessary features for audio recording.',
      });
      setHasMicPermission(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      setHasMicPermission(true);
      startRecording(stream);
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setHasMicPermission(false);
      toast({
          variant: 'destructive',
          title: 'Microphone Access Denied',
          description: 'Please enable microphone permissions in your browser settings to use the speech feature.',
      });
    }
  }, [listeningState, startRecording, stopRecording, toast]);
  
  const handleTypedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleGenerate(typedPrompt);
  };
  
  const handleClearCanvas = () => setImages([]);
  
  const handleImageClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFocusedImageId(id);
  };
  
  const focusedImage = images.find(img => img.id === focusedImageId);

  const isBusy = isGenerating || listeningState === 'thinking';

  const getButtonState = () => {
    if (hasMicPermission === false) return { text: 'Mic Disabled', variant: 'destructive', icon: <MicOff />, disabled: true };
    if (listeningState === 'listening') return { text: 'Listening...', variant: 'destructive', icon: <MicOff />, disabled: false };
    if (listeningState === 'thinking') return { text: 'Thinking...', variant: 'secondary', icon: <LoaderCircle className="animate-spin" />, disabled: true };
    return { text: 'Start Dreaming', variant: 'default', icon: <Mic />, disabled: false };
  }

  const {text: buttonText, variant: buttonVariant, icon: buttonIcon, disabled: buttonDisabled} = getButtonState();

  return (
    <div className="flex flex-col h-dvh bg-background text-foreground font-headline overflow-hidden">
      
      <header className="flex items-center justify-between p-4 border-b shrink-0 z-20 bg-background/80 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Cloud className="text-primary size-7" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Nano Dream</h1>
            <p className="text-sm text-muted-foreground -mt-1">Turn your words into wonders</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant={layoutMode === 'timeline' ? "secondary" : "ghost"} size="icon" onClick={() => setLayoutMode('timeline')} aria-label="Timeline View">
            <List />
          </Button>
          <Button variant={layoutMode === 'collage' ? "secondary" : "ghost"} size="icon" onClick={() => setLayoutMode('collage')} aria-label="Collage View">
            <LayoutGrid />
          </Button>
          <Button variant="ghost" size="icon" onClick={handleClearCanvas} aria-label="Clear Canvas">
            <Trash2 />
          </Button>
        </div>
      </header>
      
      <main className="flex-1 relative" onDoubleClick={() => setFocusedImageId(null)}>
        {images.length === 0 && !isBusy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
            <WandSparkles className="size-16 text-muted-foreground/50 mb-4" />
            <h2 className="text-2xl font-bold">Describe Your Vision</h2>
            <p className="text-muted-foreground max-w-md mt-2">Choose your input method below, speak or type your idea, and an image will appear on the canvas.</p>
          </div>
        )}
        
        {isBusy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/50 backdrop-blur-sm z-30">
            <LoaderCircle className="size-12 text-primary animate-spin mb-4" />
            <p className="text-lg font-medium">
              {listeningState === 'thinking' ? 'Processing your vision...' : 'Dreaming up your image...'}
            </p>
            {typedPrompt && <p className="text-muted-foreground mt-2 max-w-md text-center">"{typedPrompt}"</p>}
          </div>
        )}

        <div className={cn(
          "h-full w-full transition-all duration-500",
          layoutMode === 'timeline' && 'p-4 overflow-y-auto'
        )}>
          <div className={cn(
            "relative h-full w-full",
            layoutMode === 'timeline' && "flex flex-row flex-wrap gap-4 items-start"
          )}>
            {images.map((image, index) => (
              <div
                key={image.id}
                onClick={(e) => handleImageClick(e, image.id)}
                className={cn(
                  "rounded-lg shadow-lg hover:shadow-2xl transition-all duration-300 ease-in-out cursor-pointer group bg-card",
                  layoutMode === 'collage' ? "absolute w-[30vw] max-w-sm aspect-[10/16]" : "relative w-64 aspect-[10/16] shrink-0",
                  focusedImageId === image.id && layoutMode === 'collage' && "z-10",
                  focusedImageId !== image.id && focusedImageId !== null && "opacity-30 blur-sm"
                )}
                style={layoutMode === 'collage' ? {
                  top: `${image.position.top}%`,
                  left: `${image.position.left}%`,
                  transform: `rotate(${image.position.rotate}deg) scale(${focusedImageId === image.id ? 1.1 : 1})`,
                  zIndex: focusedImageId === image.id ? 50 : index,
                } : {}}
              >
                <Image
                  src={image.url}
                  alt={image.prompt}
                  fill
                  className="object-cover rounded-lg"
                  sizes="(max-width: 768px) 50vw, 30vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent rounded-lg opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4">
                  <p className="text-white/90 text-sm line-clamp-2">{image.prompt}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {focusedImageId && focusedImage && (
          <div 
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center"
            onClick={() => setFocusedImageId(null)}
          >
            <Card 
              className="w-[90vw] max-w-lg shadow-2xl animate-in fade-in zoom-in-95" 
              onClick={e => e.stopPropagation()}
            >
              <CardHeader>
                <CardTitle>Generated Dream</CardTitle>
                <CardDescription>From your words to a visual reality.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="aspect-[10/16] relative rounded-lg overflow-hidden border">
                  <Image src={focusedImage.url} alt={focusedImage.prompt} fill className="object-cover" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm mb-1 text-muted-foreground">Your Input</h4>
                  <p className="text-sm bg-muted/50 p-3 rounded-md italic">"{focusedImage.prompt}"</p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      <footer className="p-4 border-t z-20 bg-background/80 backdrop-blur-sm">
        <Tabs value={inputMode} onValueChange={(value) => setInputMode(value as InputMode)} className="w-full max-w-2xl mx-auto">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="speak"><Speech className="mr-2" />Speak</TabsTrigger>
            <TabsTrigger value="type"><Type className="mr-2" />Type</TabsTrigger>
          </TabsList>
          <TabsContent value="speak" className="mt-4 flex flex-col items-center justify-center gap-4">
             {hasMicPermission === false && (
                <Alert variant="destructive" className="w-full">
                  <AlertTitle>Microphone Access Required</AlertTitle>
                  <AlertDescription>
                    You have denied microphone access. Please enable it in your browser settings to use this feature. You may need to refresh the page after granting permission.
                  </AlertDescription>
                </Alert>
             )}
             <Button
                onClick={handleToggleListen}
                className="w-48 h-12 text-lg"
                variant={buttonVariant as any}
                disabled={buttonDisabled}
              >
                {buttonIcon}
                <span>{buttonText}</span>
              </Button>
          </TabsContent>
          <TabsContent value="type" className="mt-4">
            <form onSubmit={handleTypedSubmit} className="flex items-center gap-2">
              <Textarea
                placeholder="A futuristic cityscape at sunset, with flying cars..."
                value={typedPrompt}
                onChange={(e) => setTypedPrompt(e.target.value)}
                className="resize-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleTypedSubmit(e);
                  }
                }}
              />
              <Button type="submit" size="icon" className="h-full" disabled={isBusy || !typedPrompt.trim()}>
                <Send />
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </footer>
    </div>
  );
}
