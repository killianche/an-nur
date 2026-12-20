// Положительное значение — вправо от верхнего края экрана.
export function turnToQibla(bearing: number, heading: number, screenAngle = 0) {
  return ((bearing - heading - screenAngle) % 360 + 540) % 360 - 180;
}

export function usableHeading(deg: number, accuracy: number) {
  return deg >= 0 && deg < 360 && accuracy >= 0 && accuracy <= 20;
}
