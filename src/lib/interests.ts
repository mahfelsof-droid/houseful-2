const EMOJI: Record<string, string> = {
  hiking: "🥾", skiing: "⛷️", cooking: "🍳", baking: "🥐", running: "🏃", cycling: "🚲", football: "⚽", bouldering: "🧗",
  yoga: "🧘", "board games": "🎲", film: "🎬", jazz: "🎷", music: "🎵", photography: "📷", reading: "📚", languages: "🗣️",
  "start-ups": "🚀", volunteering: "🤝", theatre: "🎭", coffee: "☕", tennis: "🎾", gaming: "🎮", chess: "♟️", swimming: "🏊",
  dancing: "💃", rowing: "🚣", sailing: "⛵", choir: "🎤", debating: "🎙️", handball: "🤾", podcasts: "🎧", gardening: "🌱",
  wine: "🍷", tea: "🍵", design: "✏️",
};
export function interestEmoji(tag: string): string {
  return EMOJI[tag.toLowerCase()] ?? "✨";
}
