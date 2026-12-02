import { IconBriefcase, IconHome2, IconListDetails, IconPlus } from '@tabler/icons-react'

export const NAV_LINKS = [
  { to: '/', label: 'Dashboard', mobileLabel: 'Home', icon: IconHome2, end: true },
  { to: '/projects', label: 'Projects', icon: IconBriefcase, end: false },
  { to: '/activity', label: 'Activity', icon: IconListDetails, end: false },
  { to: '/create', label: 'Create project', mobileLabel: 'Create', icon: IconPlus, end: true },
]
