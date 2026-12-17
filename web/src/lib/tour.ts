// The five stories of the guided demo. Each step names something on screen (a data-tour mark) and says one thing about it.
// Steps tap what they point at, unless they only `look`.

export type Step = { find: string; say: string; look?: boolean; hold?: number }
export type Chapter = { key: string; title: string; line: string; art: string; student: string; start: string; steps: Step[] }

export const CHAPTERS: Chapter[] = [
  {
    key: 'order',
    title: 'One order, three rewards',
    line: 'A week, a badge and a Run at once',
    art: 'flame',
    student: 'riya',
    start: '/app',
    steps: [
      { find: 'hero', look: true, say: 'Riya has kept a 4-week streak. Two orders a week is all it takes, and the target never rises.' },
      { find: 'wins', look: true, say: 'The next order unlocks three rewards at once, and the app says so up front.' },
      { find: 'rest-r108', say: 'So Riya orders tonight instead of settling for the mess.' },
      { find: 'add-r108-1', say: 'Rajma chawal. The menu comes from Swiggy’s Food MCP server.' },
      { find: 'view-cart', say: 'Into the cart.' },
      { find: 'coupon', say: 'Last week’s streak coupon is waiting here, so it gets used.' },
      { find: 'unlocks', look: true, say: 'Riya sees exactly what this order earns before paying.' },
      { find: 'pay', say: 'Payment is simulated. The bill comes from Swiggy’s own cart.' },
      { find: 'earned', look: true, hold: 5200, say: 'Streak week 5, the Silver badge and 10 days in a row. One order did all three.' },
      { find: 'track', say: 'And the order is on its way to Gate D.' },
      { find: 'eta', look: true, hold: 5200, say: 'Two orders a week is now a habit, not an escape from a bad meal.' }
    ]
  },
  {
    key: 'leave',
    title: 'Leave from a bad mess meal',
    line: 'Meal Leave replaces only the bad ones',
    art: 'tiffin',
    student: 'riya',
    start: '/app',
    steps: [
      { find: 'take-leave', say: 'The mess fee is already paid. Riya keeps the mess and takes leave only from its bad meals.' },
      { find: 'menu-by', look: true, say: 'One student adds the weekly menu. The whole hostel shares it.' },
      { find: 'pick-all', say: 'The app spots the meals Riya would skip, from dislikes and the hostel’s ratings.' },
      { find: 'find-food', say: 'Now replacements for all of them, together.' },
      { find: 'replacement', look: true, hold: 5200, say: 'Partner kitchens within 3 km, in budget, with the Bronze discount taken off.' },
      { find: 'book', say: 'Booked in one tap.' },
      { find: 'booked', look: true, hold: 6000, say: 'At 9 pm the night before, the restaurants and the mess both get the count. Less food is wasted.' },
      { find: 'booked-done', say: 'These meals also complete the week and add to the Daily Run.' }
    ]
  },
  {
    key: 'full',
    title: 'A week of meals, one price',
    line: 'Dev lives in a PG and has no mess',
    art: 'thali',
    student: 'dev',
    start: '/app/tiffin',
    steps: [
      { find: 'partner-row', look: true, say: 'Dev has no mess, so one partner kitchen cooks the whole week.' },
      { find: 'days', look: true, say: 'Dev chooses the days and when each meal should arrive.' },
      { find: 'plan-menu', look: true, say: 'The menu fills itself in, and any dish can be changed at the same price.' },
      { find: 'review', say: 'Swiggy sets one clear price for the plan.' },
      { find: 'start-plan', say: 'The Tiffin wallet pays for one meal at a time, the night before.' },
      { find: 'plan-done', say: 'Every Tiffin day counts for the streak and the Daily Run too.' },
      { find: 'skip', say: 'Plans change, so any meal can be skipped until 9 pm the night before.' },
      { find: 'plan-card', look: true, hold: 5200, say: 'A skipped meal is not charged, and the kitchen never cooks it.' }
    ]
  },
  {
    key: 'backlog',
    title: 'A missed week, revived',
    line: 'Ananya uses a Backlog to keep Silver',
    art: 'medal-silver',
    student: 'ananya',
    start: '/app',
    steps: [
      { find: 'save-streak', say: 'Ananya missed last week. A 7-week streak and a Silver badge are about to go.' },
      { find: 'risk', look: true, say: 'A Backlog revives one missed week, twice per streak.' },
      { find: 'revive', say: 'The catch helps restaurants: it has to be somewhere Ananya has never ordered from.' },
      { find: 'backlog-on', look: true, say: 'The cart knows this order brings the week back.' },
      { find: 'pay', say: 'One order is all it takes.' },
      { find: 'track', say: 'The streak is back, the badge stays, and a new restaurant has a new customer.' }
    ]
  },
  {
    key: 'proxy',
    title: 'A friend covers one',
    line: 'Rohan borrows an order with Proxy',
    art: 'medal-gold',
    student: 'rohan',
    start: '/app/league',
    steps: [
      { find: 'attendance', say: 'Rohan holds Gold, but it is a busy week and Rohan is one order short.' },
      { find: 'proxy-card', look: true, say: 'Sara is the streak partner, with three orders. Rohan can borrow one a week.' },
      { find: 'borrow', say: 'One order moves across. It comes off Sara’s count.' },
      { find: 'borrow-yes', say: 'Sara still has two, so both of them keep their week.' },
      { find: 'reward-ok', say: 'That makes two, so week 10 pays its coupon.' },
      { find: 'streak', look: true, hold: 5200, say: 'A streak is easier to keep when a friend is in it.' }
    ]
  }
]
