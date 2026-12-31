export const pages = [
  {
    slug: '',
    keyword: 'YouTube Monetization Checker',
    heading: 'YouTube Monetization Checker',
    title: 'YouTube Monetization Checker for Channels & Videos',
    description:
      'Check a YouTube channel, video or Short for public monetization signals. See paid promotion disclosures, recent uploads and what only the creator can confirm.',
    label: 'Checker',
  },
  {
    slug: 'tools/youtube-monetization-eligibility-calculator',
    keyword: 'YouTube Monetization Eligibility Calculator',
    heading: 'YouTube Monetization Eligibility Calculator',
    label: 'Eligibility Calculator',
    title: 'YouTube Monetization Eligibility Calculator | YPP Rules',
    description:
      'Check your progress toward fan funding and ad revenue sharing with Studio numbers. Compare 2026 and 2027 YPP thresholds for subscribers, hours and Shorts views.',
    blurb: 'See how close you are to joining the YouTube Partner Program.',
    icon: 'check',
  },
  {
    slug: 'tools/youtube-watch-hours-calculator',
    keyword: 'YouTube Watch Hours Calculator',
    heading: 'YouTube Watch Hours Calculator',
    label: 'Watch Hours Calculator',
    title: 'YouTube Watch Hours Calculator | Views to Reach Your Goal',
    description:
      'Convert views and average view duration into hours. Estimate how many more views you need for 3,000, 4,000 or 8,000 watch hours, and account for expiring hours.',
    blurb: 'Turn views and average view duration into watch hours.',
    icon: 'clock',
  },
  {
    slug: 'tools/youtube-rpm-calculator',
    keyword: 'YouTube RPM Calculator',
    heading: 'YouTube RPM Calculator',
    label: 'RPM Calculator',
    title: 'YouTube RPM Calculator | Revenue per 1,000 Views',
    description:
      'Calculate your YouTube RPM from estimated revenue and views or Shorts engaged views. Check your units, separate formats and understand how RPM differs from CPM.',
    blurb: 'Calculate your revenue per 1,000 views using your own numbers.',
    icon: 'coins',
  },
  {
    slug: 'guides/how-to-check-if-a-youtube-channel-is-monetized',
    keyword: 'how to check if a YouTube channel is monetized',
    heading: 'How to Check if a YouTube Channel Is Monetized',
    label: 'Checking a channel',
    title: 'How to Check if a YouTube Channel Is Monetized',
    description:
      'Learn which public clues can show commercial activity, how to check your own YPP status in Studio and what to request when verifying a creator partnership.',
  },
  {
    slug: 'guides/youtube-monetization-requirements',
    keyword: 'YouTube monetization requirements',
    heading: 'YouTube Monetization Requirements',
    label: 'Monetization requirements',
    title: 'YouTube Monetization Requirements | 2026 & 2027 YPP Rules',
    description:
      'Compare YouTube’s 2026 and 2027 thresholds for early access, ads and Premium. See which watch hours and Shorts views count and what changes for existing partners.',
  },
  {
    slug: 'guides/can-youtube-videos-have-ads-without-monetization',
    keyword: 'can YouTube videos have ads without monetization',
    heading: 'Can YouTube Videos Have Ads Without Monetization?',
    label: 'Ads without monetization',
    title: 'Can YouTube Videos Have Ads Without Monetization?',
    description:
      'Yes. Find out why ads appear on videos outside YPP, how copyright claims affect payments and what a viewer or creator can check about a specific video.',
  },
]
export const path = (id: number) => (id ? '/' + pages[id].slug + '/' : '/')
export const studio = 'https://studio.youtube.com/'
export const official = {
  changes: 'https://support.google.com/youtube/answer/12843009?hl=en',
  announcement:
    'https://blog.youtube/news-and-events/youtube-partner-program-updates-2027-new-opportunities-earn/',
  ypp: 'https://support.google.com/youtube/answer/72851?hl=en',
  early: 'https://support.google.com/youtube/answer/13429240?hl=en',
  ads: 'https://support.google.com/youtube/answer/2475463?hl=en',
  rpm: 'https://support.google.com/youtube/answer/9314357?hl=en',
  paid: 'https://support.google.com/youtube/answer/154235?hl=en',
  policy: 'https://support.google.com/youtube/answer/1311392?hl=en',
}
