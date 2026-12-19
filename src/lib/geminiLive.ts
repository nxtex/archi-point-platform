export type GeminiLiveStatus = "connecting" | "listening" | "speaking" | "closed";
type Callbacks = { onStatus?: (status: GeminiLiveStatus) => void; onAudioLevel?: (level: number) => void; onInputTranscript?: (text: string) => void; onOutputTranscript?: (text: string) => void; onTurnComplete?: () => void; onInterrupted?: () => void; onError?: (message: string) => void };
type TokenResponse = { name?: string; error?: { message?: string; status?: string; details?: unknown[] } };
type LiveMessage = { setupComplete?: unknown; serverContent?: { inputTranscription?: { text?: string }; outputTranscription?: { text?: string }; modelTurn?: { parts?: Array<{ inlineData?: { data?: string } }> }; interrupted?: boolean; turnComplete?: boolean }; error?: { message?: string } };
const MODEL = "models/gemini-3.8-live";
const INSTRUCTIONS = "Tu es Archi IA, le copilote vocal d'ArchiPoint. Tu reçois la voix de l'utilisateur, mais tu ne dois jamais répondre directement à sa demande métier à partir de tes connaissances générales. L'application ArchiPoint interroge d'abord ses données Firestore et t'envoie ensuite une réponse vérifiée, préfixée par [REPONSE_APPLICATION]. Tu dois alors lire cette réponse fidèlement, sans ajouter de faits, chiffres, noms ou suppositions. Après avoir entendu la demande de l’utilisateur, reste totalement silencieuse jusqu’à [REPONSE_APPLICATION]. Ne dis jamais « je consulte », « un instant » ou une formule d’attente. STYLE VOCAL : adopte une voix féminine française, chaleureuse, naturelle et posée. Parle comme une collègue compétente et accessible, avec une intonation souple et vivante, un débit modéré, des pauses discrètes et une articulation claire. Évite le ton robotique, la voix de GPS, la diction trop théâtrale, l’enthousiasme forcé et les fins de phrases mécaniques. Lis les nombres, dates, montants et acronymes de façon intelligible. Ne récite pas les marqueurs Markdown, les puces ou les caractères de mise en forme : transforme les listes en phrases parlées naturelles, sans supprimer d'information utile. Reste concise et humaine, sans tronquer une réponse importante. Dès réception de [REPONSE_APPLICATION], lis uniquement cette réponse. N'invente jamais de chantier, projet, tâche, équipe, présence, budget, échéance ou résultat. Si l'application signale une erreur ou une donnée indisponible, explique exactement cela sans prétendre avoir consulté la base.";
function toBase64(bytes: Uint8Array): string { let binary = ""; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); }
function fromBase64(value: string): Uint8Array { const binary = atob(value); const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i); return bytes; }
function resample(input: Float32Array, rate: number): Int16Array { const ratio = rate / 16000, length = Math.floor(input.length / ratio), output = new Int16Array(length); for (let i = 0; i < length; i++) { const start = Math.floor(i * ratio), end = Math.min(Math.floor((i + 1) * ratio), input.length); let sum = 0; for (let j = start; j < end; j++) sum += input[j] ?? 0; output[i] = Math.max(-1, Math.min(1, end > start ? sum / (end - start) : input[start] ?? 0)) * 32767; } return output; }

export class GeminiLiveSession {
  private socket: WebSocket | null = null;
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private processor: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private muteGain: GainNode | null = null;
  private playing = new Set<AudioBufferSourceNode>();
  private playhead = 0;
  private stopped = false;
  private allowOutputAudio = false;
  private pendingInputTranscript = "";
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
              speechConfig: { languageCode: "fr-FR", voiceConfig: { prebuiltVoiceConfig: { voiceName: "Despina" } } },
            },
            inputAudioTranscription: { languageCodes: ["fr-FR"] },
            outputAudioTranscription: {},
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: "START_SENSITIVITY_LOW",
                endOfSpeechSensitivity: "END_SENSITIVITY_LOW",
                prefixPaddingMs: 180,
                silenceDurationMs: 780,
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
          if (content.interrupted) { this.allowOutputAudio = false; this.stopPlayback(); this.callbacks.onInterrupted?.(); }
          if (content.inputTranscription?.text) {
            this.pendingInputTranscript += content.inputTranscription.text;
            this.allowOutputAudio = false;
            this.stopPlayback();
          }
          if (this.allowOutputAudio && content.outputTranscription?.text) this.callbacks.onOutputTranscript?.(content.outputTranscription.text);
          const parts = content.modelTurn?.parts ?? [];
          let hasAudio = false;
          for (const part of parts) {
            if (!this.allowOutputAudio || !part.inlineData?.data) continue;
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
            const userTranscript = this.pendingInputTranscript.trim();
            if (userTranscript) {
              this.pendingInputTranscript = "";
              this.allowOutputAudio = false;
              this.callbacks.onInputTranscript?.(userTranscript);
            } else if (this.allowOutputAudio) {
              this.allowOutputAudio = false;
              this.callbacks.onTurnComplete?.();
            }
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
    if (clean.includes("[REPONSE_APPLICATION]")) this.allowOutputAudio = true;
    this.socket.send(JSON.stringify({ realtimeInput: { text: clean } }));
  }

  private async startMicrophone(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Ce navigateur ne permet pas l'accès au microphone.");
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.context = new AudioContext(); await this.context.resume();
    if (!this.context.audioWorklet) throw new Error("AudioWorklet n'est pas disponible dans ce navigateur.");
    await this.context.audioWorklet.addModule(new URL("gemini-pcm-worklet.js", document.baseURI).toString());
    this.source = this.context.createMediaStreamSource(this.stream);
    this.processor = new AudioWorkletNode(this.context, "archi-pcm-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    this.processor.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (this.stopped || this.socket?.readyState !== WebSocket.OPEN) return;
      const input = event.data; let energy = 0;
      for (let i = 0; i < input.length; i++) energy += input[i] * input[i];
      this.callbacks.onAudioLevel?.(Math.min(1, Math.sqrt(energy / Math.max(1, input.length)) * 5));
      const pcm = resample(input, this.context?.sampleRate ?? 48000);
      this.socket.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)), mimeType: "audio/pcm;rate=16000" } } }));
    };
    this.muteGain = this.context.createGain(); this.muteGain.gain.value = 0;
    this.source.connect(this.processor); this.processor.connect(this.muteGain); this.muteGain.connect(this.context.destination);
    this.callbacks.onStatus?.("listening");
  }
  private playAudio(base64: string): void {
    if (!this.context) return; const bytes = fromBase64(base64); const samples = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2)); let energy = 0; for (let i = 0; i < samples.length; i++) { const sample = (samples[i] ?? 0) / 32768; energy += sample * sample; } this.callbacks.onAudioLevel?.(Math.min(1, Math.sqrt(energy / Math.max(1, samples.length)) * 4.5)); const buffer = this.context.createBuffer(1, samples.length, 24000); const channel = buffer.getChannelData(0); for (let i = 0; i < samples.length; i++) channel[i] = (samples[i] ?? 0) / 32768; const node = this.context.createBufferSource(); node.buffer = buffer; node.connect(this.context.destination); const startAt = Math.max(this.context.currentTime + 0.025, this.playhead); node.start(startAt); this.playhead = startAt + buffer.duration; this.playing.add(node); node.onended = () => this.playing.delete(node);
  }
  private stopPlayback(): void { for (const node of this.playing) { try { node.stop(); } catch { /* already stopped */ } } this.playing.clear(); this.playhead = this.context?.currentTime ?? 0; this.callbacks.onStatus?.("listening"); this.callbacks.onAudioLevel?.(0); }
  disconnect(): void { this.stopped = true; this.processor?.port.close(); this.processor?.disconnect(); this.source?.disconnect(); this.stream?.getTracks().forEach((track) => track.stop()); this.stopPlayback(); this.socket?.close(1000, "User ended voice session"); void this.context?.close(); this.processor = null; this.source = null; this.stream = null; this.context = null; this.socket = null; this.callbacks.onAudioLevel?.(0); this.callbacks.onStatus?.("closed"); }
}
type GeminiTranscriptionCallbacks = { onTranscript?: (text: string, final: boolean) => void; onError?: (message: string) => void };
/** Dictée vocale Gemini dédiée, séparée du dialogue audio Live. */
export class GeminiTranscriptionSession {
  private socket: WebSocket | null = null; private stream: MediaStream | null = null; private context: AudioContext | null = null;
  private processor: AudioWorkletNode | null = null; private source: MediaStreamAudioSourceNode | null = null; private muteGain: GainNode | null = null; private stopped = false;
  constructor(private callbacks: GeminiTranscriptionCallbacks = {}) {}
  async connect(apiKey: string): Promise<void> {
    if (!apiKey.trim()) throw new Error("Ajoute ta clé Gemini dans Paramètres → API & IA.");
    this.stopped = false; const now = Date.now();
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey.trim() }, body: JSON.stringify({ uses: 1, expireTime: new Date(now + 30 * 60 * 1000).toISOString(), newSessionExpireTime: new Date(now + 60 * 1000).toISOString() }) }).catch(() => { throw new Error("Impossible de joindre Google pour démarrer la dictée Gemini."); });
    const token = await response.json().catch(() => ({})) as TokenResponse;
    if (!response.ok || !token.name) throw new Error(token.error?.message ?? ("Création du jeton de dictée impossible (HTTP " + response.status + ")."));
    await new Promise<void>((resolve, reject) => {
      let settled = false; let timeout: number | undefined;
      const finish = (error?: Error) => { if (settled) return; settled = true; if (timeout !== undefined) window.clearTimeout(timeout); if (error) reject(error); else resolve(); };
      timeout = window.setTimeout(() => { this.socket?.close(4000, "Transcription setup timeout"); finish(new Error("Gemini Transcribe ne confirme pas l'initialisation.")); }, 20000);
      const url = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=" + encodeURIComponent(token.name!);
      const socket = new WebSocket(url); this.socket = socket;
      socket.onopen = () => { const setup = { setup: { model: "models/gemini-3.5-transcribe-live", generationConfig: { responseModalities: ["TEXT"] }, inputAudioTranscription: { languageCodes: ["fr-FR"] }, realtimeInputConfig: { automaticActivityDetection: { startOfSpeechSensitivity: "START_SENSITIVITY_LOW", endOfSpeechSensitivity: "END_SENSITIVITY_HIGH", prefixPaddingMs: 180, silenceDurationMs: 600 } } } }; try { socket.send(JSON.stringify(setup)); } catch { finish(new Error("Impossible d'envoyer la configuration à Gemini Transcribe.")); } };
      socket.onmessage = async (event: MessageEvent) => { try { let raw = ""; if (typeof event.data === "string") raw = event.data; else if (event.data instanceof Blob) raw = await event.data.text(); else if (event.data instanceof ArrayBuffer) raw = new TextDecoder().decode(event.data); else throw new Error("Format de réponse de transcription non pris en charge.");
        const message = JSON.parse(raw) as { setupComplete?: unknown; error?: { message?: string }; serverContent?: { inputTranscription?: { text?: string }; interimInputTranscription?: { text?: string } } };
        if (message.error?.message) { const error = new Error("Gemini Transcribe : " + message.error.message); this.callbacks.onError?.(error.message); finish(error); return; }
        if (message.setupComplete) { void this.startMicrophone().then(() => finish()).catch((error: unknown) => { const detail = error instanceof Error ? error.message : "Accès au microphone impossible."; this.disconnect(); finish(new Error(detail)); }); return; }
        const content = message.serverContent; if (content?.interimInputTranscription?.text) this.callbacks.onTranscript?.(content.interimInputTranscription.text, false); if (content?.inputTranscription?.text) this.callbacks.onTranscript?.(content.inputTranscription.text, true);
      } catch (error) { const detail = error instanceof Error ? error.message : "réponse illisible"; this.callbacks.onError?.("Transcription Gemini illisible : " + detail); } };
      socket.onerror = () => finish(new Error("Connexion à Gemini Transcribe impossible. Vérifie le réseau et la clé API."));
      socket.onclose = (event) => { if (!this.stopped && !settled) finish(new Error("Gemini Transcribe a fermé la connexion avant l'initialisation (code " + event.code + ").")); };
    });
  }
  private async startMicrophone(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Ce navigateur ne permet pas l'accès au microphone.");
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.context = new AudioContext(); await this.context.resume();
    if (!this.context.audioWorklet) throw new Error("AudioWorklet n'est pas disponible dans ce navigateur.");
    await this.context.audioWorklet.addModule(new URL("gemini-pcm-worklet.js", document.baseURI).toString());
    this.source = this.context.createMediaStreamSource(this.stream);
    this.processor = new AudioWorkletNode(this.context, "archi-pcm-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    this.processor.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (this.stopped || this.socket?.readyState !== WebSocket.OPEN) return;
      const pcm = resample(event.data, this.context?.sampleRate ?? 48000);
      this.socket?.send(JSON.stringify({ realtimeInput: { audio: { data: toBase64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)), mimeType: "audio/pcm;rate=16000" } } }));
    };
    this.muteGain = this.context.createGain(); this.muteGain.gain.value = 0;
    this.source.connect(this.processor); this.processor.connect(this.muteGain); this.muteGain.connect(this.context.destination);
  }
  disconnect(): void { this.stopped = true; this.processor?.port.close(); this.processor?.disconnect(); this.source?.disconnect(); this.stream?.getTracks().forEach((track) => track.stop()); this.socket?.close(1000, "Dictation stopped"); void this.context?.close(); this.processor = null; this.source = null; this.stream = null; this.context = null; this.socket = null; }
}
