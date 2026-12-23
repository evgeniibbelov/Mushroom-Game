export type Language = 'en' | 'ru';

const STORAGE_KEY = 'understory-language';

/** Russian unless English was chosen on the start screen. */
function storedLanguage(): Language {
  try { return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'ru'; } catch { return 'ru'; }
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
  'Ctrl (hold)': 'Ctrl (удерживать)',
  'Turn the view left / right, look up / down (without the mouse)': 'Повернуть обзор влево / вправо, смотреть вверх / вниз (без мыши)',
  'Crouch: lower view, slow and quiet; no jumping': 'Присесть: низкий обзор, медленно и тихо; прыгать нельзя',
  'Quick collect: put the mushroom under the finder straight into the basket, without inspecting it': 'Быстрый сбор: гриб под прицелом сразу в корзину, без осмотра',
  'Left click': 'Левая кнопка мыши',
  'On the lookout tower: pick up the binoculars from the rail. Then the mouse wheel zooms, <kbd>E</kbd> <kbd>Q</kbd> <kbd>Right click</kbd> put them down, and the name of what you look at appears': 'На башне: взять бинокль с перил. Колесо мыши меняет увеличение, <kbd>E</kbd> <kbd>Q</kbd> <kbd>Правая кнопка</kbd> кладут бинокль, а название того, на что вы смотрите, появляется на экране',
  'Inspect a mushroom, pick berries, or name an animal, plant, droppings or tracks': 'Осмотреть гриб, собрать ягоды или узнать название животного, растения, помёта или следов',
  'Open the mushroom basket': 'Открыть корзину для грибов',
  'Forest sound on / off': 'Звук леса вкл. / выкл.',
  'Pause / resume': 'Пауза / продолжить',
  'This list of controls': 'Этот список управления',
  'on a ladder': 'на лестнице',
  'Summit': 'Вершина', 'West trail': 'Западная тропа', 'South trail': 'Южная тропа', 'To the lookouts and the summit': 'К площадкам и вершине', 'Top of the mountain': 'Вершина горы', 'Lookout': 'Смотровая площадка', 'Rest and look around': 'Отдохните и осмотритесь',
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
  'Points for mushrooms and berries': 'Очки за грибы и ягоды',
  'Mushrooms kept / edible mushrooms in the forest, and weight - open basket (B)': 'Собрано съедобных грибов / всего съедобных в лесу и вес — открыть корзину (B)',
  'Berries and fruit kept / edible berries and fruit - berry basket (G)': 'Собрано съедобных ягод и плодов / всего съедобных ягод и плодов — корзина для ягод (G)',
  'Mushroom score': 'Очки за грибы',
  '0 g': '0 г', 'points': 'очков', 'mushrooms': 'грибов', 'weight': 'вес',
  'Mute forest sound': 'Выключить звуки леса', 'Enable forest sound': 'Включить звуки леса', 'Forest sound': 'Звуки леса',
  'Pause walk': 'Приостановить прогулку', 'Resume walk': 'Продолжить прогулку', 'Pause (Escape)': 'Пауза (Escape)',
  'Attempt history': 'История попыток',
  'Forest map': 'Карта леса', 'Animal map': 'Карта животных', 'Animal map (M)': 'Карта животных (M)', 'Mushroom map': 'Карта грибов', 'Forest map (M)': 'Карта леса (M)',
  'Basket exceeds 2 kg': 'В корзине больше 2 кг',
  'Inspect mushroom': 'Осмотреть гриб', 'Inspect animal': 'Осмотреть животное', 'Inspect berries': 'Осмотреть ягоды', 'Inspect plant': 'Осмотреть растение', 'Inspect': 'Осмотреть', 'Inspect droppings': 'Осмотреть помёт',
  'Fernwood trail': 'Тропа Фернвуд', 'Sunlit clearing': 'Солнечная поляна', '08:42 AM': '08:42',
  'FINES': 'ШТРАФЫ',
  // Inspection
  'Mushroom inspection': 'Осмотр гриба', 'A CLOSER LOOK': 'ПОДРОБНЕЕ',
  'Rotate left': 'Повернуть влево', 'Rotate right': 'Повернуть вправо', 'Turn over': 'Перевернуть', 'Inspection zoom': 'Масштаб осмотра',
  'Leave on the ground without deciding (Escape)': 'Оставить на земле, не решая (Escape)',
  'Leave on ground': 'Оставить на земле', 'Discard': 'Выбросить', 'Keep in basket': 'Положить в корзину',
  'Added to your basket': 'Добавлено в корзину', 'Left on the forest floor': 'Оставлено на земле',
  'Edible': 'Съедобный', 'Poisonous': 'Ядовитый', ' in this game': ' в этой игре',
  'Edible in this game': 'Съедобный в этой игре', 'Medicinal, not poisonous': 'Лекарственный, не ядовитый', 'Poisonous in this game': 'Ядовитый в этой игре',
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
  'Keep in berry basket': 'Положить в корзину для ягод',
  'Mushroom basket': 'Корзина для грибов', 'Berry basket': 'Корзина для ягод',
  'Berry map': 'Карта ягод',
  'WILD BERRIES': 'ЛЕСНЫЕ ЯГОДЫ', 'Berry basket contents': 'Содержимое корзины для ягод', 'Open berry basket': 'Открыть корзину для ягод', 'Close berry basket': 'Закрыть корзину для ягод',
  'Berry basket (G)': 'Корзина для ягод (G)', 'berries': 'ягод', 'BERRIES': 'ЯГОДЫ', 'No berries collected': 'Ягод пока нет', 'Berries gathered': 'Собранные ягоды', 'Added to your berry basket': 'Добавлено в корзину для ягод',
  'Pick berries': 'Собрать ягоды', 'Pick berries, or inspect a mushroom': 'Собрать ягоды или осмотреть гриб', 'Open the berry basket': 'Открыть корзину для ягод',
  'Nothing gathered yet.': 'Пока ничего не собрано.',
  // History
  'PAST WALKS': 'ПРОШЛЫЕ ПРОГУЛКИ', 'Close history': 'Закрыть историю', 'Attempt': 'Попытка', 'Started': 'Начало', 'Score': 'Счёт', 'Result': 'Итог',
  'No attempts yet.': 'Попыток пока нет.', 'Saved in this browser': 'Сохранено в этом браузере',
  'Session only: browser storage is unavailable': 'Только на время сеанса: хранилище браузера недоступно',
  'In progress': 'Идёт', 'Wolf warning': 'Предупреждение волка', 'Bear warning': 'Предупреждение медведя', 'Adder bite': 'Укус гадюки', 'Scorpion sting': 'Укус скорпиона', 'Savanna attack': 'Нападение в саванне', 'Snow leopard attack': 'Нападение снежного барса', 'Left walk': 'Ушли с прогулки',
  // Touch controls
  'Movement controls': 'Управление движением', 'Walk forward': 'Идти вперёд', 'Walk left': 'Идти влево', 'Walk backward': 'Идти назад', 'Walk right': 'Идти вправо',
  'Jump': 'Прыжок', 'Run': 'Бег', 'Quiet movement': 'Тихий шаг',
  // Map and animals
  'FERNWOOD RESERVE': 'ЗАПОВЕДНИК ФЕРНВУД', 'Close map': 'Закрыть карту', 'Forest paths, meadows and river': 'Лесные тропы, луга и река',
  'You (cone = facing)': 'Вы (конус — направление взгляда)', 'You': 'Вы', 'Forester': 'Лесник', 'Live forest map': 'Живая карта леса',
  'Forest paths, river and animals': 'Лесные тропы, река и животные', 'Your map position and facing direction': 'Ваше положение на карте и направление взгляда',
  'N': 'С', 'W': 'З', 'E': 'В',
  'WILDLIFE DISCOVERIES': 'ВСТРЕЧИ С ЖИВОТНЫМИ', 'Animal overview': 'Обзор животных', 'Close animal overview': 'Закрыть обзор животных',
  'Fish map': 'Карта рыб', 'Droppings map': 'Карта помёта', 'Tracks map': 'Карта следов', 'Inspect tracks': 'Осмотреть следы', 'Inspect remains': 'Осмотреть останки', 'Fish caught (20 points each)': 'Поймано рыб (по 20 очков за каждую)', 'Fish caught': 'Поймано рыб', 'Fish species caught': 'Видов рыб поймано', 'Fish caught out of all in the lake (20 points for every fish)': 'Рыб поймано из всех в озере (20 очков за каждую рыбу)', 'fish': 'рыб', 'caught': 'поймано',
  'Fish basket': 'Корзина для рыбы', 'Open the fish basket': 'Открыть корзину для рыбы', 'Close fish basket': 'Закрыть корзину для рыбы', 'Fish basket contents': 'Содержимое корзины для рыбы', 'LAKE CATCH': 'УЛОВ С ОЗЕРА', 'FISH': 'РЫБА', 'No fish caught': 'Рыбы пока нет', 'Nothing caught yet.': 'Пока ничего не поймано.', 'biggest': 'самая крупная',
  'Added to the fish basket': 'Добавлено в корзину для рыбы', 'Board the boat': 'Сесть в лодку', 'Look through binoculars': 'Посмотреть в бинокль', 'Leave the boat': 'Выйти из лодки',
  'The fish hangs on the line. Click to drop it into the basket': 'Рыба повисла на леске. Нажмите, чтобы бросить её в корзину',
  'Float rod': 'Поплавочная удочка', 'Spinning rod': 'Спиннинг', '1 float rod, 2 spinning': '1 — поплавочная, 2 — спиннинг', 'Reel in first': 'Сначала смотайте снасть',
  'Spinning rod: cast the lure far, reel it in slowly': 'Спиннинг: забросьте блесну далеко и медленно подматывайте', 'Float rod: bait for peaceful fish': 'Поплавочная удочка: наживка для мирной рыбы',
  'Reel in slowly (hold the mouse button to reel faster)': 'Подматывайте блесну медленно (держите кнопку мыши, чтобы быстрее)', 'A strike! Click now to set the hook': 'Хватка! Подсекайте — нажмите!', 'The lure is back. Click to cast again': 'Блесна вернулась. Нажмите, чтобы забросить снова',
  'In the boat: take the float rod (bait, peaceful fish) or the spinning rod (lure, pike and perch)': 'В лодке: взять поплавочную удочку (наживка, мирная рыба, окунь) или спиннинг (блесна: щука, судак, окунь)',
  'Click to cast the line': 'Нажмите, чтобы забросить удочку', 'Cast out over the water': 'Забросьте удочку на воду', 'Wait for a bite': 'Ждите поклёвки',
  'Nothing seems to live here. Try elsewhere on the lake': 'Здесь рыбы нет. Попробуйте в другом месте озера', 'A bite! Click now': 'Клюёт! Подсекайте — нажмите!',
  'Hold the mouse button to reel in': 'Держите кнопку мыши, чтобы вытягивать рыбу', 'Landed!': 'Поймана!',
  'It got away. Click to cast again': 'Сорвалась. Нажмите, чтобы забросить снова', 'The fish slipped the hook. Click to cast again': 'Рыба сошла с крючка. Нажмите, чтобы забросить снова',
  'Come alongside the pier or the shore to step out': 'Подплывите к пристани или берегу, чтобы выйти', 'Finish with the fish first': 'Сначала закончите с рыбой',
  'Fish live in two haunts each. Row to a marked patch and cast there. Each fish is worth 20 points.': 'Каждый вид водится в двух местах. Подплывите к отмеченному пятну и забросьте удочку. Каждая рыба — 20 очков.',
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

export function unit(text: 'g' | 'kg' | 'm' | 'cm'): string {
  if (language === 'en') return text;
  return { g: 'г', kg: 'кг', m: 'м', cm: 'см' }[text];
}

/** Translates the text and accessible labels already in the page. Applied once after the interface is built. */
export function translateDom(root: ParentNode = document.body): void {
  if (language === 'en') { document.documentElement.lang = 'en'; return; }
  const walker = document.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);
  for (const node of nodes) {
    const value = node.nodeValue ?? '';
    const key = normalise(value);
    // A lone letter on a keycap is the key's name, not a compass direction (the dictionary has W -> З and E -> В for the compass).
    if (key.length === 1 && node.parentElement?.closest('kbd')) continue;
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
