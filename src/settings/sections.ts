import { Bell, BookOpen, Cloud, Gem, Info, Library, MessageCircleQuestionMark, Palette, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'

export type SettingsSectionId =
  'account' | 'reading' | 'appearance' | 'library' | 'backup' | 'ai' | 'plus' | 'notifications' | 'privacy' | 'about'

export const SETTINGS_SECTIONS: Array<{
  id: SettingsSectionId
  title: string
  subtitle: string
  icon: LucideIcon
  keywords: string
}> = [
  { id: 'account', title: 'Account', subtitle: 'Profile, sign-in options and account security', icon: UserRound,
    keywords: 'name email password passkey face id fingerprint pin sign in sign out delete account other devices' },
  { id: 'appearance', title: 'Appearance', subtitle: 'Colors, background and visual effects', icon: Palette,
    keywords: 'personalization accent custom hue theme color colour strength sidebar picture wallpaper animation reduce motion compact layout density accessibility' },
  { id: 'reading', title: 'Reading', subtitle: 'Text, page layout and read aloud', icon: BookOpen,
    keywords: 'font text size page color theme paper sepia night dark high contrast spacing width paragraphs justify drop caps tap chapter reading learning mode listening speech speed screen awake' },
  { id: 'library', title: 'Library', subtitle: 'Books, search, reading goals and public library', icon: Library,
    keywords: 'sort index full text search rebuild storage remove books clear library confirmation goal highlights home public library location' },
  { id: 'ai', title: 'Noema', subtitle: 'AI responses and data permissions', icon: MessageCircleQuestionMark,
    keywords: 'ai assistant answer length notes book text spoilers meaning related passages semantic search on device share data privacy' },
  { id: 'notifications', title: 'Notifications', subtitle: 'Review reminders and notification permissions', icon: Bell,
    keywords: 'reminders review cards due test notification browser permission' },
  { id: 'backup', title: 'Backup and sync', subtitle: 'Cloud storage, library folder and local backups', icon: Cloud,
    keywords: 'automatic sync online accounts google drive onedrive dropbox export restore zip encrypted backup reconnect folder' },
  { id: 'privacy', title: 'Privacy and security', subtitle: 'Data storage, privacy policy and local data', icon: ShieldCheck,
    keywords: 'privacy security encryption data delete device privacy policy terms of service permissions guest notes' },
  { id: 'plus', title: 'Noesis Plus', subtitle: 'Subscription, billing and usage', icon: Gem,
    keywords: 'plan price monthly yearly annual trial noema questions allowance billing cancel manage subscription' },
  { id: 'about', title: 'About', subtitle: 'Version, support and third-party credits', icon: Info,
    keywords: 'version build contact developer help support introduction tutorial sounds license credits proairetos' },
]

export function normalizeSection(id: SettingsSectionId): SettingsSectionId {
  return SETTINGS_SECTIONS.some((section) => section.id === id) ? id : 'account'
}

export function searchSettings(query: string) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return SETTINGS_SECTIONS.filter((item) => {
    const text = `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
