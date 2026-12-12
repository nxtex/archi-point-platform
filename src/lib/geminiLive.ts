export type GeminiLiveStatus = "connecting" | "listening" | "speaking" | "closed";
type Callbacks = { onStatus?: (status: GeminiLiveStatus) => void; onInputTranscript?: (text: string) => void; onOutputTranscript?: (text: string) => void; onTurnComplete?: () => void; onError?: (message: string) => void };
type TokenResponse = { name?: string; error?: { message?: string; status?: string; details?: unknown[] } };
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
    if (this.socket || this.stream) this.disconnect();
    this.stopped = false;
    this.callbacks.onStatus?.("connecting");

    const now = Date.now();
    const tokenResponse = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      body: JSON.stringify({
        uses: 1,
        expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
        newSessionExpireTime: new Date(now + 60 * 1000).toISOString(),
      })
    }).catch(() => {
      throw new Error("Impossible de joindre Google pour créer le jeton Gemini Live. Vérifie ta connexion Internet.");
    });

    const tokenPayload = await tokenResponse.json().catch(() => ({})) as TokenResponse;
    if (!tokenResponse.ok || !tokenPayload.name) {
      const detail = tokenPayload.error?.message ?? (tokenPayload as { message?: string }).message;
      if (tokenResponse.status === 401 || tokenResponse.status === 403) {
        throw new Error(`Clé Gemini refusée (HTTP ${tokenResponse.status}). Vérifie la clé dans Google AI Studio et l'accès à Gemini Live.${detail ? ` Détail : ${detail}` : ""}`);
      }
      if (tokenResponse.status === 404) {
        throw new Error(`Service de jetons Gemini introuvable (HTTP 404). Vérifie l'activation de l'API Gemini.${detail ? ` Détail : ${detail}` : ""}`);
      }
      const diagnostic = tokenPayload.error?.status ? ` [${tokenPayload.error.status}]` : "";
      throw new Error((detail ?? `Création du jeton Gemini Live impossible (HTTP ${tokenResponse.status || "inconnu"}).`) + diagnostic);
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let setupTimeout: number | undefined;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        if (setupTimeout !== undefined) window.clearTimeout(setupTimeout);
        if (error) reject(error);
        else resolve();
      };
      setupTimeout = window.setTimeout(() => {
        this.socket?.close(4000, "Gemini Live setup timeout");
        finish(new Error("Gemini Live ne confirme pas l'initialisation. Vérifie le modèle, la clé API et les autorisations du projet."));
      }, 20000);

      const url = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=" + encodeURIComponent(tokenPayload.name!);
      const socket = new WebSocket(url);
      this.socket = socket;

      socket.onopen = () => {
        const setup = {
          setup: {
            model: MODEL,
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: "START_SENSITIVITY_LOW",
                endOfSpeechSensitivity: "END_SENSITIVITY_LOW",
                prefixPaddingMs: 180,
                silenceDurationMs: 650,
              },
            },
            systemInstruction: { parts: [{ text: INSTRUCTIONS }] },
          },
        };
        try {
          socket.send(JSON.stringify(setup));
        } catch {
          finish(new Error("Impossible d'envoyer la configuration à Gemini Live."));
        }
      };

      socket.onmessage = async (event: MessageEvent) => {
        let raw = "";
        try {
          if (typeof event.data === "string") raw = event.data;
          else if (event.data instanceof Blob) raw = await event.data.text();
          else if (event.data instanceof ArrayBuffer) raw = new TextDecoder().decode(event.data);
          else if (ArrayBuffer.isView(event.data)) raw = new TextDecoder().decode(event.data as ArrayBufferView);
          else throw new Error("Format de trame WebSocket non pris en charge.");

          let message: LiveMessage;
          try {
            message = JSON.parse(raw) as LiveMessage;
          } catch {
            const preview = raw.slice(0, 120).replace(/[\\r\\n]+/g, " ");
            throw new Error(preview ? `Trame JSON invalide : ${preview}` : "Trame JSON vide.");
          }

          if (message.error?.message) {
            const error = new Error("Gemini Live : " + message.error.message);
            this.callbacks.onError?.(error.message);
            if (!settled) finish(error);
            return;
          }
          if (message.setupComplete) {
            void this.startMicrophone()
              .then(() => finish())
              .catch((error: unknown) => {
                const detail = error instanceof Error ? error.message : "Accès au microphone impossible.";
                this.disconnect();
                finish(new Error(detail));
              });
            return;
          }

          const content = message.serverContent;
          if (!content) return;
          if (content.interrupted) this.stopPlayback();
          if (content.inputTranscription?.text) this.callbacks.onInputTranscript?.(content.inputTranscription.text);
          if (content.outputTranscription?.text) this.callbacks.onOutputTranscript?.(content.outputTranscription.text);
          const parts = content.modelTurn?.parts ?? [];
          let hasAudio = false;
          for (const part of parts) {
            if (!part.inlineData?.data) continue;
            try {
              this.playAudio(part.inlineData.data);
              hasAudio = true;
            } catch (error) {
              const detail = error instanceof Error ? error.message : "données audio invalides";
              this.callbacks.onError?.("Audio Gemini Live impossible à décoder : " + detail);
            }
          }
          if (hasAudio) this.callbacks.onStatus?.("speaking");
          if (content.turnComplete) {
            this.callbacks.onStatus?.("listening");
            this.callbacks.onTurnComplete?.();
          }
        } catch (error) {
          const detail = error instanceof Error ? error.message : "erreur inconnue";
          this.callbacks.onError?.("Message Gemini Live illisible : " + detail);
        }
      };

      socket.onerror = () => {
        finish(new Error("Connexion WebSocket Gemini Live impossible. Vérifie le réseau, la clé API et l'accès au modèle."));
      };
      socket.onclose = (event) => {
        if (!this.stopped) {
          this.callbacks.onStatus?.("closed");
          const detail = event.reason || `code ${event.code}`;
          if (!settled) finish(new Error("Gemini Live a fermé la connexion avant la fin de l'initialisation (" + detail + ")."));
          else if (event.code !== 1000) this.callbacks.onError?.("La session Gemini Live s'est interrompue (" + detail + ").");
        }
      };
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