export type Language = 'en' | 'ru';

const STORAGE_KEY = 'understory-language';

function storedLanguage(): Language {
  try { return localStorage.getItem(STORAGE_KEY) === 'ru' ? 'ru' : 'en'; } catch { return 'en'; }
}

/** The language chosen on the start screen. Fixed for the life of the page: changing it reloads. */
export const language: Language = storedLanguage();

export function setLanguage(next: Language): void {
  if (next === language) return;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable: the choice lasts only until reload */ }
  location.reload();
}

/** Russian text keyed by the English source text (whitespace collapsed). Anything missing stays English. */
const russian: Record<string, string> = {
  'HOW TO PLAY': 'КАК ИГРАТЬ',
  'Controls': 'Управление',
  'Controls (H)': 'Управление (H)',
  'Close controls': 'Закрыть управление',
  'Walk': 'Ходьба',
  'Mouse': 'Мышь',
  'Look around': 'Осмотреться',
  'Mouse wheel': 'Колесо мыши',
  'Walk forward / back': 'Идти вперёд / назад',
  'Shift (hold)': 'Shift (удерживать)',
  'C (hold)': 'C (удерживать)',
  'Move quietly': 'Красться тихо',
  'Space': 'Пробел',
  'Left click': 'Левая кнопка мыши',
  'Inspect a mushroom, or name an animal': 'Осмотреть гриб или узнать название животного',
  'Open the basket': 'Открыть корзину',
  'Forest sound on / off': 'Звук леса вкл. / выкл.',
  'Pause / resume': 'Пауза / продолжить',
  'This list of controls': 'Этот список управления',
  'on a ladder': 'на лестнице',
  'Climb up / down: walk into the foot of the ladder; on the tower, walk to the gap in the rail': 'Вверх / вниз: подойдите к основанию лестницы; на башне подойдите к проёму в перилах',
  // Header and HUD
  'First-person woodland mushroom gathering game': 'Игра от первого лица: сбор грибов в лесу',
  'THE NORTHERN WOODLAND': 'СЕВЕРНЫЙ ЛЕС',
  'Compass': 'Компас',
  'Game actions': 'Действия в игре',
  'ANIMALS': 'ЖИВОТНЫЕ',
  'Open animal overview': 'Открыть обзор животных',
  'Animals found / total in forest': 'Найдено животных / всего в лесу',
  'Open basket': 'Открыть корзину',
  'Mushroom points, count and weight - open basket (B)': 'Очки за грибы, количество и вес — открыть корзину (B)',
  'Mushroom score': 'Очки за грибы',
  '0 g': '0 г', 'points': 'очков', 'mushrooms': 'грибов', 'weight': 'вес',
  'Mute forest sound': 'Выключить звуки леса', 'Enable forest sound': 'Включить звуки леса', 'Forest sound': 'Звуки леса',
  'Pause walk': 'Приостановить прогулку', 'Resume walk': 'Продолжить прогулку', 'Pause (Escape)': 'Пауза (Escape)',
  'Attempt history': 'История попыток',
  'Forest map': 'Карта леса', 'Animal map': 'Карта животных', 'Animal map (M)': 'Карта животных (M)', 'Mushroom map': 'Карта грибов', 'Forest map (M)': 'Карта леса (M)',
  'Basket exceeds 2 kg': 'В корзине больше 2 кг',
  'Inspect mushroom': 'Осмотреть гриб',
  'Fernwood trail': 'Тропа Фернвуд', 'Sunlit clearing': 'Солнечная поляна', '08:42 AM': '08:42',
  'FINES': 'ШТРАФЫ',
  // Inspection
  'Mushroom inspection': 'Осмотр гриба', 'A CLOSER LOOK': 'ПОДРОБНЕЕ',
  'Rotate left': 'Повернуть влево', 'Rotate right': 'Повернуть вправо', 'Turn over': 'Перевернуть', 'Inspection zoom': 'Масштаб осмотра',
  'Leave on the ground without deciding (Escape)': 'Оставить на земле, не решая (Escape)',
  'Leave on ground': 'Оставить на земле', 'Discard': 'Выбросить', 'Keep in basket': 'Положить в корзину',
  'Added to your basket': 'Добавлено в корзину', 'Left on the forest floor': 'Оставлено на земле',
  'Edible': 'Съедобный', 'Poisonous': 'Ядовитый', ' in this game': ' в этой игре',
  'Edible in this game': 'Съедобный в этой игре', 'Poisonous in this game': 'Ядовитый в этой игре',
  // Forester dialog
  'FOREST INSPECTION': 'ЛЕСНАЯ ПРОВЕРКА', 'The forester': 'Лесник', 'Continue walk': 'Продолжить прогулку',
  'Fines and the 2 kg rule are fictional game rules, not legal advice.': 'Штрафы и правило двух килограммов — выдуманные игровые правила, а не юридический совет.',
  // Game over
  'WALK FINISHED': 'ПРОГУЛКА ОКОНЧЕНА', 'Game over': 'Игра окончена', 'Start a new walk': 'Начать новую прогулку',
  'Your score fell below zero.': 'Ваш счёт стал отрицательным.',
  'Its warning ended this walk.': 'Его предупреждение закончило эту прогулку.',
  // Menu
  'Walk menu': 'Меню прогулки', 'A WALK IN THE WOODS': 'ПРОГУЛКА ПО ЛЕСУ', 'Understory': 'Подлесок',
  'Fernwood nature reserve': 'Заповедник Фернвуд', 'Opening the woodland...': 'Открываем лес...',
  'Begin walk': 'Начать прогулку', 'A quiet moment': 'Тихая минута', 'Language': 'Язык',
  'Mouse capture was blocked. Click Resume to try again.': 'Захват мыши заблокирован. Нажмите «Продолжить», чтобы повторить.',
  'Graphics': 'Графика', 'Full detail': 'Полная детализация', 'Reduced detail': 'Сниженная детализация', 'New walk': 'Новая прогулка',
  'A game, not a foraging guide. Never use it to identify wild mushrooms for eating.': 'Это игра, а не определитель грибов. Никогда не используйте её, чтобы определять дикие грибы для еды.',
  'FERNWOOD / NORTHERN LOOP': 'ФЕРНВУД / СЕВЕРНЫЙ КРУГ',
  'Graphics connection lost. Reload to return to the woodland.': 'Графическое соединение потеряно. Перезагрузите страницу, чтобы вернуться в лес.',
  'The woodland could not load. Check WebGL support and reload to try again.': 'Не удалось загрузить лес. Проверьте поддержку WebGL и перезагрузите страницу.',
  // Basket
  'Basket contents': 'Содержимое корзины', "TODAY'S FINDS": 'НАХОДКИ ДНЯ', 'Close basket': 'Закрыть корзину', 'Your basket': 'Ваша корзина',
  'No mushrooms collected': 'Грибов не собрано', 'MUSHROOMS': 'ГРИБЫ', 'TOTAL WEIGHT': 'ОБЩИЙ ВЕС',
  'Basket weight relative to 2 kilograms': 'Вес корзины относительно 2 килограммов',
  'Above the 2 kg basket threshold': 'Выше порога корзины в 2 кг', 'Return to the forest': 'Вернуться в лес',
  'Nothing gathered yet.': 'Пока ничего не собрано.',
  // History
  'PAST WALKS': 'ПРОШЛЫЕ ПРОГУЛКИ', 'Close history': 'Закрыть историю', 'Attempt': 'Попытка', 'Started': 'Начало', 'Score': 'Счёт', 'Result': 'Итог',
  'No attempts yet.': 'Попыток пока нет.', 'Saved in this browser': 'Сохранено в этом браузере',
  'Session only: browser storage is unavailable': 'Только на время сеанса: хранилище браузера недоступно',
  'In progress': 'Идёт', 'Wolf warning': 'Предупреждение волка', 'Bear warning': 'Предупреждение медведя', 'Adder bite': 'Укус гадюки', 'Left walk': 'Ушли с прогулки',
  // Touch controls
  'Movement controls': 'Управление движением', 'Walk forward': 'Идти вперёд', 'Walk left': 'Идти влево', 'Walk backward': 'Идти назад', 'Walk right': 'Идти вправо',
  'Jump': 'Прыжок', 'Run': 'Бег', 'Quiet movement': 'Тихий шаг',
  // Map and animals
  'FERNWOOD RESERVE': 'ЗАПОВЕДНИК ФЕРНВУД', 'Close map': 'Закрыть карту', 'Forest paths, meadows and river': 'Лесные тропы, луга и река',
  'You (cone = facing)': 'Вы (конус — направление взгляда)', 'You': 'Вы', 'Forester': 'Лесник', 'Live forest map': 'Живая карта леса',
  'Forest paths, river and animals': 'Лесные тропы, река и животные', 'Your map position and facing direction': 'Ваше положение на карте и направление взгляда',
  'N': 'С', 'W': 'З', 'E': 'В',
  'WILDLIFE DISCOVERIES': 'ВСТРЕЧИ С ЖИВОТНЫМИ', 'Animal overview': 'Обзор животных', 'Close animal overview': 'Закрыть обзор животных',
  'Animal': 'Животное', 'Found / total': 'Найдено / всего', 'Points': 'Очки', 'Discovered animal markers': 'Отметки найденных животных',
  'Already found': 'Уже найдено', 'Found': 'Найдено',
};

const normalise = (text: string) => text.replace(/[\s ]+/g, ' ').trim();

/** Translates one source string. Plain English passes through unchanged. */
export function t(text: string): string {
  if (language === 'en') return text;
  return russian[normalise(text)] ?? russian[text] ?? text;
}

/** Russian plural form: one (1 гриб), few (2 гриба), many (5 грибов). */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10, mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** "3 mushrooms collected" in the chosen language. */
export function collectedText(count: number): string {
  if (language === 'en') return count ? `${count} mushroom${count === 1 ? '' : 's'} collected` : 'No mushrooms collected';
  if (!count) return t('No mushrooms collected');
  return `${count} ${plural(count, 'гриб собран', 'гриба собрано', 'грибов собрано')}`;
}

/** Compass bearing letters for the eight directions, starting at north. */
export function bearings(): string[] {
  return language === 'en' ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] : ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
}

/** "points" after a number, with the right Russian ending. */
export function pointsWord(count: number): string {
  return language === 'en' ? 'points' : plural(Math.abs(count), 'очко', 'очка', 'очков');
}

export function unit(text: 'g' | 'kg' | 'm'): string {
  if (language === 'en') return text;
  return { g: 'г', kg: 'кг', m: 'м' }[text];
}

/** Translates the text and accessible labels already in the page. Applied once after the interface is built. */
export function translateDom(root: ParentNode = document.body): void {
  if (language === 'en') return;
  const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  for (const node of nodes) {
    const value = node.nodeValue ?? '';
    const key = normalise(value);
    const translated = key && russian[key];
    if (translated) node.nodeValue = value.replace(value.trim(), translated);
  }
  for (const element of Array.from((root as Element).querySelectorAll?.('[title],[aria-label]') ?? [])) {
    for (const attribute of ['title', 'aria-label']) {
      const value = element.getAttribute(attribute);
      if (value && russian[normalise(value)]) element.setAttribute(attribute, russian[normalise(value)]);
    }
  }
  document.documentElement.lang = 'ru';
  document.title = 'Подлесок | Грибная прогулка';
}
