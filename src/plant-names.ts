import type { LabelText } from './labels';

/** Names of the plants that are looked at but not picked, with the scientific name and a short field note. */
const plant = (en: string, ru: string, latin: string, detailEn: string, detailRu: string): LabelText => ({ en: `${en} (${latin})`, ru: `${ru} (${latin})`, detailEn, detailRu });

export const plantNames: Record<'spruce' | 'pine' | 'birch' | 'oak' | 'beech' | 'hazel' | 'blackthorn' | 'willow' | 'fern' | 'thorn' | 'saxaul' | 'ephedra' | 'tumbleweed' | 'grass', LabelText> = {
  spruce: plant('Norway spruce', 'Ель обыкновенная', 'Picea abies', 'Conifer with drooping branches and hanging cones', 'Хвойное дерево с поникающими ветвями и висячими шишками'),
  pine: plant('Scots pine', 'Сосна обыкновенная', 'Pinus sylvestris', 'Conifer with orange-red flaking bark and paired needles', 'Хвойное дерево с оранжево-красной шелушащейся корой и парными иглами'),
  birch: plant('Silver birch', 'Берёза повислая', 'Betula pendula', 'White bark with dark fissures and drooping twigs', 'Белая кора с тёмными трещинами и повислые веточки'),
  oak: plant('English oak', 'Дуб черешчатый', 'Quercus robur', 'Broad crown, lobed leaves, acorns on long stalks', 'Широкая крона, лопастные листья, жёлуди на длинных черешках'),
  beech: plant('European beech', 'Бук лесной', 'Fagus sylvatica', 'Smooth grey bark and glossy oval leaves', 'Гладкая серая кора и глянцевые овальные листья'),
  hazel: plant('Common hazel', 'Лещина обыкновенная', 'Corylus avellana', 'Shrub with round toothed leaves; its nuts feed squirrels and jays', 'Кустарник с округлыми зубчатыми листьями; орехи едят белки и сойки'),
  blackthorn: plant('Blackthorn', 'Тёрн колючий', 'Prunus spinosa', 'Thorny, dense shrub with blue-black sloes', 'Колючий густой кустарник с сине-чёрными плодами'),
  willow: plant('Goat willow', 'Ива козья', 'Salix caprea', 'Wide shrub with broad grey-green leaves, loved by bees in spring', 'Широкий куст с крупными серо-зелёными листьями, весной любим пчёлами'),
  fern: plant('Male fern', 'Щитовник мужской', 'Dryopteris filix-mas', 'Large fern with a shuttlecock of arching fronds', 'Крупный папоротник с воронкой дугообразных вай'),
  thorn: plant('Camel thorn', 'Верблюжья колючка', 'Alhagi pseudalhagi', 'Spiny desert shrub with small pink flowers; camels eat it', 'Колючий пустынный кустарник с мелкими розовыми цветками; его едят верблюды'),
  saxaul: plant('Black saxaul', 'Саксаул чёрный', 'Haloxylon aphyllum', 'Twisted desert tree with jointed, leafless green twigs', 'Корявое пустынное дерево с членистыми безлистными зелёными веточками'),
  ephedra: plant('Ephedra', 'Эфедра (хвойник)', 'Ephedra distachya', 'Low desert shrub with thin jointed green stems and no leaves', 'Низкий пустынный кустарник с тонкими членистыми зелёными стеблями без листьев'),
  tumbleweed: plant('Tumbleweed', 'Курай (перекати-поле)', 'Salsola tragus', 'Dry round bush that breaks off and rolls in the wind', 'Сухой шарообразный куст, отламывается и катится по ветру'),
  grass: plant('Desert grass', 'Пустынный злак', 'Stipagrostis pennata', 'Dry bunchgrass of the sands, holding the dunes together', 'Сухой дерновинный злак песков, закрепляющий дюны'),
};
