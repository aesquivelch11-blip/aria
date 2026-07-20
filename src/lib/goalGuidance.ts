export const MISSION_CATEGORIES = [
  // Bloom's three
  "Health",
  "Personal",
  "Professional",
  // Brooks' four pillars
  "Faith/Transcendence",
  "Family",
  "Friends",
  "Work",
] as const;

export const PROXY_GOAL_CRITERIA = [
  {
    name: "Non-zero-sum",
    description: "Achieving this doesn't require someone else to lose.",
    good: "Run a half-marathon",
    bad: "Be #1 in my company",
  },
  {
    name: "Approach-oriented",
    description: "Toward something positive, not away from something negative.",
    good: "I want to learn new skills",
    bad: "I don't want to be poor",
  },
  {
    name: "Non-positional",
    description: "Not based on social comparison with others.",
    good: "A home to raise a family with love",
    bad: "A house that impresses others",
  },
];

export const EXAMPLE_GOALS_BY_CATEGORY: Record<string, string[]> = {
  Health: [
    "Run a half-marathon",
    "Meditate daily for 90 days",
    "Cook 5 meals per week at home",
    "Sleep 8 hours nightly for a month",
  ],
  Personal: [
    "Read 24 books this year",
    "Write in my journal every morning",
    "Learn to play the guitar",
    "Take a photo every day for a year",
  ],
  Professional: [
    "Master React and TypeScript",
    "Publish 12 blog posts",
    "Speak at one conference",
    "Mentor a junior developer",
  ],
  "Faith/Transcendence": [
    "Daily contemplative practice for 30 minutes",
    "Volunteer weekly at a soup kitchen",
    "Study the fugues of Bach",
    "Walk an hour before dawn",
  ],
  Family: [
    "Weekly date night with my partner",
    "Call my parents every Sunday",
    "Monthly family dinner",
    "Write a letter to my future self",
  ],
  Friends: [
    "Reach out to one friend every week",
    "Host a dinner party quarterly",
    "Reconnect with an old friend",
    "Plan a trip with friends",
  ],
  Work: [
    "Earn my success through mastery, not comparison",
    "Serve my team by mentoring",
    "Build something that helps 100 people",
    "Write about what I learn",
  ],
};

export function getExampleGoals(category: string): string[] {
  return EXAMPLE_GOALS_BY_CATEGORY[category] ?? [];
}
