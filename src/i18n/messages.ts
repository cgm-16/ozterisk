// Recursively widens every string leaf of a message tree to `string`, preserving
// its key structure. Used to enforce that translated trees share the exact
// nesting and key names of the canonical English tree, without forcing their
// leaf values to match English text.
type MessageShape<T> = T extends string
  ? string
  : { [K in keyof T]: MessageShape<T[K]> };

const en = {
  title: {
    name: "ozterisk",
    summary:
      "Solve multiplication problems using limited digit tiles. Correct answers replace the tiles you spend and grant one extra tile. Incorrect answers consume your tiles without a reward. Keep your inventory balanced and survive as long as possible.",
    more: "More",
    mode: "Mode",
  },
  mode: {
    endless: "Endless",
    endlessHint: "Ten sockets, no end",
    classic: "Classic",
    classicHint: "Twenty closing to five",
    riichi: "Riichi",
    riichiHint: "Stake points, ride the pot",
  },
  language: {
    groupLabel: "Language",
  },
  howToPlay: {
    selecting:
      "Click or tap an inventory tile to place it in the next empty answer slot. Click a filled slot to return that tile to your inventory.",
    slots:
      "Answer slots fill in the order you select tiles: the first tile you choose fills the leftmost slot, so selection order determines the number you submit.",
    correct:
      "A correct answer replaces the tiles you spent and grants one extra tile.",
    incorrect:
      "An incorrect answer removes the tiles you spent and grants no reward.",
    capacity: "Your inventory holds at most ten tiles.",
    overflow:
      "If a reward would push your inventory past ten tiles, you must choose tiles to discard before play continues.",
    progress:
      "Round shows which equation is currently on screen, score counts correct answers, and streak counts consecutive correct answers. Rounds played counts every equation you have submitted, correct or incorrect. The run ends once you hold fewer tiles than the next answer requires.",
    classic:
      "Classic starts with twenty sockets and closes one every second submission, correct or not. Keep enough tiles to reach five sockets and the run is complete.",
    riichi:
      "Riichi plays like Endless, scored in points: every correct answer scores 1. Between rounds you may declare riichi: you stake {stake} of your points, and your rack locks, so an overflow drops the newest tile for you. While you ride, the first correct answer adds {stake} to the pot and each one after adds twice the last, and the fifth banks it. Tsumo banks the pot and returns your stake. A wrong answer loses both.",
    keyboard:
      "Press a digit key to select a matching tile or, during a discard, to mark it and complete the discard, Backspace to return the most recently selected tile, Escape to clear your selection, Enter to submit or continue, and R to play again once the run ends. In Riichi, D declares and T calls tsumo.",
  },
  action: {
    start: "Start Run",
    submit: "Submit",
    clear: "Clear",
    next: "Next Round",
    playAgain: "Play Again",
    share: "Share",
    copy: "Copy Result",
    riichi: "Riichi · stake {stake}",
    tsumo: "Tsumo · bank {amount}",
  },
  hud: {
    score: "Score",
    points: "Points",
    streak: "Streak",
    round: "Round",
    capacity: "Capacity",
    // The pip row is a role="img"; this is its accessible name. It has to be a
    // localised template rather than an interpolated "of", which rendered the
    // Korean name as "용량 10 of 10".
    capacityStatus: "{label} {held} of {total}",
  },
  riichi: {
    // The strip is a role="img"; this is its accessible name while riding.
    strip: "Riichi: pot {pot}, the next answer adds {next}, banks itself at {limit}",
    idle: "Riichi: not declared",
    pot: "pot {pot} · next +{next}",
  },
  result: {
    correct: "Correct",
    incorrect: "Incorrect",
    submitted: "Your answer: {value}",
    answer: "Correct answer: {value}",
    rewards: "Received {count} tiles",
    bust: "Bust: the pot of {pot} and your stick are lost.",
    bustEmpty: "Bust: your stick is lost.",
    tsumo: "Tsumo: banked {amount}.",
    limit: "The pot is full: banked {amount}.",
    locked: "Rack locked: the newest tile, {digit}, slid off.",
  },
  overflow: {
    // Classic can require two (a seal on the submission that overflows), so
    // the count is one or two; English needs the singular spelled out.
    instructionOne: "Choose a tile to discard.",
    instruction: "Choose {count} tiles to discard.",
  },
  gameOver: {
    title: "Game Over",
    reason: "Not enough tiles left to answer.",
    winTitle: "Run Complete",
    winReason: "You reached the floor with tiles in hand.",
    finalHand: "Finished with {held} tiles in {floor} sockets",
    rounds: "Rounds played",
    longestStreak: "Longest streak",
    bestTsumo: "Best tsumo",
    restartHint: "Press R to play again",
  },
  share: {
    copied: "Result copied.",
    failed: "Could not share or copy the result.",
    riichiHeading: "ozterisk Riichi — Points: {points}",
  },
  answerSlot: {
    filled: "Answer slot {position}: {digit}",
    empty: "Answer slot {position}: empty",
  },
  tile: {
    digitLabel: "Digit {digit}",
    newLabel: "New tile",
    discardLabel: "Marked for discard",
    face: {
      wild: "Wildcard: any digit",
      odd: "Odd tile: 1, 3, 5, 7, or 9",
      even: "Even tile: 0, 2, 4, 6, or 8",
      low: "Digits 0 to 4",
      high: "Digits 5 to 9",
      nbr: "Digits {low} to {high}",
    },
  },
  playtest: {
    copyLog: "Copy playtest log",
  },
} as const;

const ko = {
  title: {
    name: "ozterisk",
    summary:
      "제한된 숫자 타일로 곱셈 문제를 푸세요. 정답을 맞히면 사용한 타일을 보충하고 타일 한 개를 추가로 받습니다. 오답에 사용한 타일은 보상 없이 사라집니다. 타일 구성을 관리하며 최대한 오래 살아남으세요.",
    more: "더 보기",
    mode: "모드",
  },
  mode: {
    endless: "엔드리스",
    endlessHint: "열 칸, 끝없이",
    classic: "클래식",
    classicHint: "스물에서 다섯까지",
    riichi: "리치",
    riichiHint: "포인트 걸고 판돈 키우기",
  },
  language: {
    groupLabel: "언어",
  },
  howToPlay: {
    selecting:
      "인벤토리 타일을 클릭하거나 탭하면 다음 빈 정답 칸에 놓입니다. 채워진 칸을 클릭하면 타일이 인벤토리로 돌아갑니다.",
    slots:
      "정답 칸은 선택한 순서대로 채워집니다. 먼저 선택한 타일이 맨 왼쪽 칸에 들어가므로 선택 순서가 제출할 숫자를 결정합니다.",
    correct: "정답이면 사용한 타일을 보충하고 타일 한 개를 추가로 받습니다.",
    incorrect: "오답이면 사용한 타일이 보상 없이 사라집니다.",
    capacity: "인벤토리는 최대 열 개의 타일까지 보관할 수 있습니다.",
    overflow: "보상으로 인벤토리가 열 개를 초과하면, 계속하기 전에 버릴 타일을 선택해야 합니다.",
    progress:
      "라운드는 현재 화면에 표시된 문제의 번호이며, 점수는 정답 횟수를, 연속 정답은 이어지는 정답 횟수를 나타냅니다. 진행한 라운드는 정답과 오답을 포함해 지금까지 제출한 문제 수를 나타냅니다. 다음 정답에 필요한 타일보다 보유한 타일이 적어지면 게임이 종료됩니다.",
    classic:
      "클래식은 스무 칸으로 시작해 정답 여부와 관계없이 두 번 제출할 때마다 한 칸씩 닫힙니다. 다섯 칸에 도달할 때까지 타일을 지키면 완주합니다.",
    riichi:
      "리치는 엔드리스와 같지만 포인트로 셉니다. 정답마다 1포인트입니다. 라운드 사이에 리치를 선언할 수 있습니다. {stake}포인트를 걸면 타일판이 잠겨, 넘친 타일은 가장 새 타일이 자동으로 버려집니다. 리치 중 첫 정답은 판돈에 {stake}을 더하고, 이후 정답은 직전의 두 배를 더하며, 다섯 번째 정답에서 판돈을 받습니다. 쯔모를 누르면 판돈과 건 포인트를 받고, 오답이면 둘 다 잃습니다.",
    keyboard:
      "숫자 키를 누르면 일치하는 타일을 선택하거나, 버리기 중에는 타일을 표시해 바로 버리기를 완료하며, Backspace 키로 가장 최근에 선택한 타일을 되돌리고, Escape 키로 선택을 지우며, Enter 키로 제출하거나 다음으로 진행하고, 게임이 끝나면 R 키로 다시 시작합니다. 리치에서는 D로 선언하고 T로 쯔모합니다.",
  },
  action: {
    start: "게임 시작",
    submit: "제출",
    clear: "지우기",
    next: "다음 라운드",
    playAgain: "다시 하기",
    share: "공유",
    copy: "결과 복사",
    riichi: "리치 · {stake}포인트 걸기",
    tsumo: "쯔모 · {amount} 받기",
  },
  hud: {
    score: "점수",
    points: "포인트",
    streak: "연속 정답",
    round: "라운드",
    capacity: "용량",
    capacityStatus: "{label} {total} 중 {held}",
  },
  riichi: {
    strip: "리치: 판돈 {pot}, 다음 정답 +{next}, {limit}에서 자동 정산",
    idle: "리치: 선언 전",
    pot: "판돈 {pot} · 다음 +{next}",
  },
  result: {
    correct: "정답",
    incorrect: "오답",
    submitted: "제출한 답: {value}",
    answer: "정답: {value}",
    rewards: "타일 {count}개 획득",
    bust: "실패: 판돈 {pot}포인트와 건 포인트를 잃었습니다.",
    bustEmpty: "실패: 건 포인트를 잃었습니다.",
    tsumo: "쯔모: {amount}포인트를 받았습니다.",
    limit: "판돈이 가득 찼습니다: {amount}포인트를 받았습니다.",
    locked: "타일판 잠김: 가장 새 타일({digit})이 버려졌습니다.",
  },
  overflow: {
    instructionOne: "버릴 타일 1개를 선택하세요.",
    instruction: "버릴 타일 {count}개를 선택하세요.",
  },
  gameOver: {
    title: "게임 종료",
    reason: "답을 만들 타일이 부족합니다.",
    winTitle: "완주",
    winReason: "타일을 남긴 채 바닥에 도달했습니다.",
    finalHand: "{floor}칸 중 타일 {held}개로 완주",
    rounds: "진행한 라운드",
    longestStreak: "최장 연속 정답",
    bestTsumo: "최고 쯔모",
    restartHint: "R 키를 눌러 다시 하기",
  },
  share: {
    copied: "결과를 복사했습니다.",
    failed: "결과를 공유하거나 복사하지 못했습니다.",
    riichiHeading: "ozterisk 리치 — 포인트: {points}",
  },
  answerSlot: {
    filled: "정답 칸 {position}: {digit}",
    empty: "정답 칸 {position}: 비어 있음",
  },
  tile: {
    digitLabel: "숫자 {digit}",
    newLabel: "새 타일",
    discardLabel: "버릴 타일로 표시됨",
    face: {
      wild: "와일드카드: 모든 숫자",
      odd: "홀수 타일: 1, 3, 5, 7, 9",
      even: "짝수 타일: 0, 2, 4, 6, 8",
      low: "숫자 0–4",
      high: "숫자 5–9",
      nbr: "숫자 {low}–{high}",
    },
  },
  playtest: {
    copyLog: "플레이테스트 기록 복사",
  },
} as const satisfies MessageShape<typeof en>;

export const messages = { en, ko } as const;

export type MessageTree = typeof en;
