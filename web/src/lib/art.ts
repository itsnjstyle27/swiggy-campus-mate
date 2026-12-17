// Every food picture in the app. They are rendered by web/art (no stock photos, no downloads) and picked here:
// first by the demo catalogue's dish id, then by words in the dish name, so live menus get a fitting picture too.

const BY_ID: Record<string, string> = {
  'r101-1': 'dal-makhani', 'r101-2': 'paneer-roti', 'r101-3': 'chole-kulcha', 'r101-4': 'chicken-roti', 'r101-5': 'paratha', 'r101-6': 'egg-curry',
  'r102-1': 'dosa', 'r102-2': 'thali', 'r102-3': 'idli-vada', 'r102-4': 'bisi-bele', 'r102-5': 'dosa-paneer',
  'r103-1': 'biryani-chicken', 'r103-2': 'biryani-veg', 'r103-3': 'biryani-egg', 'r103-4': 'biryani-paneer', 'r103-5': 'chilli-chicken',
  'r104-1': 'noodles', 'r104-2': 'chilli-chicken', 'r104-3': 'fried-rice', 'r104-4': 'noodles-paneer',
  'r105-1': 'roll-paneer', 'r105-2': 'roll-chicken', 'r105-3': 'roll-fries', 'r105-4': 'roll-chicken',
  'r106-1': 'thali', 'r106-2': 'thali-rajma', 'r106-3': 'thali-paneer', 'r106-4': 'kadhi-chawal',
  'r107-1': 'bowl-chicken', 'r107-2': 'bowl-paneer', 'r107-3': 'bowl-chole', 'r107-4': 'bowl-egg',
  'r108-1': 'rajma-chawal', 'r108-2': 'chole-chawal', 'r108-3': 'dal-rice', 'r108-4': 'aloo-gobhi',
  'r109-1': 'dosa-mysore', 'r109-2': 'uttapam', 'r109-3': 'dosa-rava',
  'r110-1': 'roll-chicken', 'r110-2': 'mutton-rice', 'r110-3': 'roll-paneer', 'r110-4': 'fish-rice',
  'r201-1': 'pizza', 'r201-2': 'pizza-paneer', 'r202-1': 'paratha', 'r202-2': 'paratha', 'r203-1': 'momos', 'r203-2': 'momos-fried',
  'r204-1': 'coffee-fries', 'r205-1': 'biryani-chicken', 'r206-1': 'pav-bhaji', 'r207-1': 'burger', 'r207-2': 'burger',
  'r208-1': 'gulab-jamun', 'r208-2': 'gulab-jamun', 'r209-1': 'chai-samosa', 'r209-2': 'coffee-fries', 'r210-1': 'salad', 'r210-2': 'bowl-chicken'
}

const BY_WORD: [RegExp, string][] = [
  [/egg.*biryani/, 'biryani-egg'], [/paneer.*biryani/, 'biryani-paneer'], [/(chicken|mutton).*biryani/, 'biryani-chicken'], [/biryani|pulao/, 'biryani-veg'],
  [/mysore/, 'dosa-mysore'], [/rava/, 'dosa-rava'], [/dosa/, 'dosa'], [/uttapam/, 'uttapam'], [/idli|vada/, 'idli-vada'], [/bisi|khichdi/, 'bisi-bele'],
  [/paneer.*pizza/, 'pizza-paneer'], [/pizza/, 'pizza'], [/burger/, 'burger'], [/fried.*momo/, 'momos-fried'], [/momo|dumpling/, 'momos'],
  [/(chicken|egg|mutton).*(roll|wrap)/, 'roll-chicken'], [/roll|wrap|frankie/, 'roll-paneer'], [/paneer.*noodle|noodle.*paneer/, 'noodles-paneer'],
  [/noodle|chow|maggi|pasta/, 'noodles'], [/manchurian|chilli chicken/, 'chilli-chicken'], [/fried rice|schezwan/, 'fried-rice'],
  [/thali|meals/, 'thali'], [/kulche?a?|bhature/, 'chole-kulcha'], [/rajma/, 'rajma-chawal'], [/chole|chana/, 'chole-chawal'], [/kadhi/, 'kadhi-chawal'],
  [/makhani/, 'dal-makhani'], [/dal|sambar/, 'dal-rice'], [/paratha/, 'paratha'], [/pav bhaji|pav/, 'pav-bhaji'], [/samosa|chai|tea/, 'chai-samosa'],
  [/gulab|jamun|rasgulla|sweet|dessert|ice cream/, 'gulab-jamun'], [/salad/, 'salad'], [/coffee|shake|fries/, 'coffee-fries'],
  [/butter chicken|chicken/, 'chicken-roti'], [/mutton|lamb/, 'mutton-rice'], [/fish|prawn/, 'fish-rice'], [/egg/, 'egg-curry'], [/paneer/, 'paneer-roti'],
  [/gobhi|aloo|sabzi|bhindi/, 'aloo-gobhi'], [/bowl/, 'bowl-paneer']
]

export function dishArt(id?: string | null, name?: string | null) {
  if (id && BY_ID[id]) return BY_ID[id]
  const n = (name ?? '').toLowerCase()
  return BY_WORD.find(([re]) => re.test(n))?.[1] ?? 'thali'
}

const RESTAURANT: Record<string, string> = {
  r101: 'paneer-roti', r102: 'dosa', r103: 'biryani-chicken', r104: 'noodles', r105: 'roll-paneer', r106: 'thali', r107: 'bowl-paneer', r108: 'rajma-chawal',
  r109: 'uttapam', r110: 'fish-rice', r201: 'pizza', r202: 'paratha', r203: 'momos', r204: 'coffee-fries', r205: 'biryani-chicken', r206: 'pav-bhaji',
  r207: 'burger', r208: 'gulab-jamun', r209: 'chai-samosa', r210: 'salad',
  d1: 'burger', d2: 'chicken-roti', d3: 'dosa', d4: 'momos', d5: 'coffee-fries', d6: 'paneer-roti'
}
export const restaurantArt = (id: string, hint = '') => RESTAURANT[id] ?? dishArt(null, hint)

const INSTAMART = ['noodles', 'coffee', 'chips', 'malt', 'poha', 'energy', 'notebook', 'bananas', 'yoghurt', 'cookies', 'latte', 'sachets']
export const instamartArt = (id: string) => `im-${INSTAMART[Number(id.slice(1)) - 1] ?? 'chips'}`

/** Reward pictures by where the reward is spent. */
export const rewardArt = (r: { kind: string; badge?: string | null; channel: string }) =>
  r.kind === 'badge' && r.badge ? `medal-${r.badge}` : r.kind === 'run' ? (r.channel === 'gift' ? 'gift' : r.channel === 'food_free' ? 'bag' : 'trophy') : 'flame'
