// Aviso sonoro breve cuando algo no se puede guardar o no está en la lista.
let contexto: AudioContext | null = null;

export function sonarError(): void {
  try {
    contexto ??= new AudioContext();
    const oscilador = contexto.createOscillator();
    const volumen = contexto.createGain();
    oscilador.frequency.value = 220;
    volumen.gain.value = 0.05;
    oscilador.connect(volumen).connect(contexto.destination);
    oscilador.start();
    oscilador.stop(contexto.currentTime + 0.12);
  } catch {
    // Sin audio disponible: el mensaje en pantalla alcanza
  }
}
