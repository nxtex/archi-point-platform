export type GeminiLiveStatus = "connecting" | "listening" | "speaking" | "closed";
type Callbacks = { onStatus?: (status: GeminiLiveStatus) => void; onInputTranscript?: (text: string) => void; onOutputTranscript?: (text: string) => void; onTurnComplete?: () => void; onError?: (message: string) => void };
type TokenResponse = { name?: string; error?: { message?: string } };
type LiveMessage = { setupComplete?: unknown; serverContent?: { inputTranscription?: { text?: string }; outputTranscription?: { text?: string }; modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> }; interrupted?: boolean; turnComplete?: boolean }; error?: { message?: string } };
const MODEL = "models/gemini-3.8-live";
const INSTRUCTIONS = "Tu es Archi IA, le copilote intelligent d'ArchiPoint. Tu échanges oralement en français naturel, avec une voix chaleureuse, concise et professionnelle. Tu aides à comprendre l'activité, analyser les données fournies et guider l'utilisateur dans l'application. Ne prétends jamais avoir consulté des données ou effectué une action si cela n'a pas été fait. Pour toute action qui modifie des données métier, demande une confirmation explicite avant exécution. Réponds de façon conversationnelle et laisse l'utilisateur t'interrompre.";
function toBase64(bytes: Uint8Array): string { let binary = ""; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }
function fromBase64(value: string): Uint8Array { const binary = atob(value); const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i); return bytes; }
function resample(input: Float32Array, rate: number): Int16Array { const ratio = rate / 16000, length = Math.floor(input.length / ratio), output = new Int16Array(length); for (let i = 0; i < length; i++) { const start = Math.floor(i * ratio), end = Math.min(Math.floor((i + 1) * ratio), input.length); let sum = 0; for (let j = start; j < end; j++) sum += input[j]; output[i] = Math.max(-1, Math.min(1, end > start ? sum / (end - start) : input[start] ?? 0)) * 32767; } return output; }

export class GeminiLiveSession {
  private socket: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private processor: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private muteGain: GainNode | null = null;
  private playing = new Set<AudioBufferSourceNode>();
  private playhead = 0;
  private stopped = false;
  constructor(private callbacks: Callbacks = {}) {}
  async connect(apiKey: string): Promise<void> {
    if (!apiKey.trim()) throw new Error("Ajoute ta clé Gemini dans Paramètres → API & IA.");
    this.stopped = false; this.callbacks.onStatus?.("connecting");
    const now = Date.now();
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() }, body: JSON.stringify({ uses: 1, expireTime: new Date(now + 30 * 60 * 1000).toISOString(), newSessionExpireTime: new Date(now + 60 * 1000).toISOString(), liveConnectConstraints: { model: MODEL, config: { responseModalities: ["AUDIO"], inputAudioTranscription: {}, outputAudioTranscription: {}, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } }, realtimeInputConfig: { automaticActivityDetection: { startOfSpeechSensitivity: "START_SENSITIVITY_LOW", endOfSpeechSensitivity: "END_SENSITIVITY_LOW", prefixPaddingMs: 180, silenceDurationMs: 650 } }, systemInstruction: { parts: [{ text: INSTRUCTIONS }] } } } }) });
    const token = await response.json() as TokenResponse;
    if (!response.ok || !token.name) throw new Error(token.error?.message ?? "Impossible d'obtenir un jeton temporaire Gemini Live. Vérifie la clé et l'accès au modèle.");
    await new Promise<void>((resolve, reject) => {
      const url = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=" + encodeURIComponent(token.name ?? "");
      const socket = new WebSocket(url); this.socket = socket;
      socket.onopen = () => socket.send(JSON.stringify({ setup: { model: MODEL, generationConfig: { responseModalities: ["AUDIO"] }, inputAudioTranscription: {}, outputAudioTranscription: {}, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } }, realtimeInputConfig: { automaticActivityDetection: { startOfSpeechSensitivity: "START_SENSITIVITY_LOW", endOfSpeechSensitivity: "END_SENSITIVITY_LOW", prefixPaddingMs: 180, silenceDurationMs: 650 } }, systemInstruction: { parts: [{ text: INSTRUCTIONS }] } } }));
      socket.onmessage = (event) => { try { const message = JSON.parse(String(event.data)) as LiveMessage; if (message.setupComplete) { void this.startMicrophone().then(resolve).catch(reject); return; } if (message.error?.message) { this.callbacks.onError?.(message.error.message); return; } const content = message.serverContent; if (!content) return; if (content.interrupted) this.stopPlayback(); if (content.inputTranscription?.text) this.callbacks.onInputTranscript?.(content.inputTranscription.text); if (content.outputTranscription?.text) this.callbacks.onOutputTranscript?.(content.outputTranscription.text); const parts = content.modelTurn?.parts ?? []; for (const part of parts) if (part.inlineData?.data) this.playAudio(part.inlineData.data); if (parts.some((part) => part.inlineData?.data)) this.callbacks.onStatus?.("speaking"); if (content.turnComplete) { this.callbacks.onStatus?.("listening"); this.callbacks.onTurnComplete?.(); } } catch { this.callbacks.onError?.("Réponse audio Gemini Live illisible."); } };
      socket.onerror = () => reject(new Error("Connexion Gemini Live impossible. Vérifie le réseau et l'accès au modèle."));
      socket.onclose = (event) => { if (!this.stopped) { this.callbacks.onStatus?.("closed"); if (event.code !== 1000) this.callbacks.onError?.(event.reason || "La session vocale s'est interrompue (code " + event.code + ")."); } };
    });
  }
  sendText(text: string): void {
    const clean = text.trim();
    if (!clean || this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ realtimeInput: { text: clean } }));
  }

  private async startMicrophone(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Ce navigateur ne permet pas l'accès au microphone.");
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.context = new AudioContext(); await this.context.resume(); this.source = this.context.createMediaStreamSource(this.stream); this.processor = this.context.createScriptProcessor(4096, 1, 1);
    this.processor.onaudioprocess = (event) => { if (this.stopped || this.socket?.readyState !== WebSocket.OPEN) return; const pcm = resample(event.inputBuffer.getChannelData(0), this.context?.sampleRate ?? 48000); this.socket.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(new Uint8Array(pcm.buffer)), mimeType: "audio/pcm;rate=16000" } } })); };
    this.muteGain = this.context.createGain(); this.muteGain.gain.value = 0; this.source.connect(this.processor); this.processor.connect(this.muteGain); this.muteGain.connect(this.context.destination); this.callbacks.onStatus?.("listening");
  }
  private playAudio(base64: string): void {
    if (!this.context) return; const bytes = fromBase64(base64); const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2)); const buffer = this.context.createBuffer(1, samples.length, 24000); const channel = buffer.getChannelData(0); for (let i = 0; i < samples.length; i++) channel[i] = samples[i] / 32768; const node = this.context.createBufferSource(); node.buffer = buffer; node.connect(this.context.destination); const startAt = Math.max(this.context.currentTime + 0.025, this.playhead); node.start(startAt); this.playhead = startAt + buffer.duration; this.playing.add(node); node.onended = () => this.playing.delete(node);
  }
  private stopPlayback(): void { for (const node of this.playing) { try { node.stop(); } catch { /* already stopped */ } } this.playing.clear(); this.playhead = this.context?.currentTime ?? 0; this.callbacks.onStatus?.("listening"); }
  disconnect(): void { this.stopped = true; this.processor?.disconnect(); this.source?.disconnect(); this.stream?.getTracks().forEach((track) => track.stop()); this.stopPlayback(); this.socket?.close(1000, "User ended voice session"); void this.context?.close(); this.processor = null; this.source = null; this.stream = null; this.context = null; this.socket = null; this.callbacks.onStatus?.("closed"); }
}