// Настройки этого устройства (не синхронизируются): озвучка и упражнения.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setVoiceSlow } from './speech';

const KEY = 'kami.prefs';
export const DEFAULT_PREFS = {
  autoplay: true,     // сразу озвучивать новое слово
  speaking: true,     // упражнения «Скажи вслух»
  slowVoice: false,   // говорить медленнее
  sfx: true,          // звуки верного / неверного ответа
  music: true,        // фоновая музыка в меню (быстрая кнопка 🔇 на главной)
  snow: true,         // зимой (1 дек – 10 янв) падают снежинки на главной и на карте тем
  winterMap: true,    // зимой карта тем в снегу: ёлки и сугробы
  topicsView: 'map',  // темы предмета: карта или список
  world: 'meadow',    // мир карты тем: meadow | space | alien | desert | sea | crystal
};

export async function loadPrefs() {
  try {
    const p = { ...DEFAULT_PREFS, ...JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') };
    setVoiceSlow(p.slowVoice);
    return p;
  } catch (e) {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(p) {
  setVoiceSlow(p.slowVoice);
  try { await AsyncStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* не страшно */ }
}
