import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement>
const base = (p: P) => ({
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2.25,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
  ...p,
})

export const PlusIcon = (p: P) => (<svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>)
export const MinusIcon = (p: P) => (<svg {...base(p)}><path d="M5 12h14" /></svg>)
export const XIcon = (p: P) => (<svg {...base(p)}><path d="M6 6l12 12M18 6L6 18" /></svg>)
export const CheckIcon = (p: P) => (<svg {...base(p)}><path d="M5 13l4 4L19 7" /></svg>)
export const TrashIcon = (p: P) => (<svg {...base(p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>)
export const CartIcon = (p: P) => (<svg {...base(p)}><path d="M3 4h2l2.4 11h10.2L20 8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></svg>)
export const SearchIcon = (p: P) => (<svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>)
export const BackspaceIcon = (p: P) => (<svg {...base(p)}><path d="M9 5h11v14H9l-6-7z" /><path d="M13 9.5l4 5M17 9.5l-4 5" /></svg>)
export const CashIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /></svg>)
export const QrIcon = (p: P) => (<svg {...base(p)}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 14h2v2M14 18h2M18 18h2v2" /></svg>)
export const TransferIcon = (p: P) => (<svg {...base(p)}><path d="M4 8h14l-3-3M20 16H6l3 3" /></svg>)
export const CardIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18M7 15h3" /></svg>)
export const LockIcon = (p: P) => (<svg {...base(p)}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>)
export const BoltIcon = (p: P) => (<svg {...base(p)} fill="currentColor" strokeWidth={1}><path d="M13 2L4 14h6l-1 8 9-12h-6z" /></svg>)
export const ImageIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="1.8" /><path d="M21 16l-5-5-8 8" /></svg>)
export const CameraIcon = (p: P) => (<svg {...base(p)}><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><circle cx="12" cy="13.5" r="3.5" /></svg>)
export const EditIcon = (p: P) => (<svg {...base(p)}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>)
export const ArchiveIcon = (p: P) => (<svg {...base(p)}><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10h14V9M10 13h4" /></svg>)
export const HistoryIcon = (p: P) => (<svg {...base(p)}><path d="M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>)
export const ChevronIcon = (p: P) => (<svg {...base(p)}><path d="M6 9l6 6 6-6" /></svg>)
export const PrintIcon = (p: P) => (<svg {...base(p)}><path d="M7 9V4h10v5M7 17H4v-6h16v6h-3M7 14h10v6H7z" /></svg>)
export const LogoutIcon = (p: P) => (<svg {...base(p)}><path d="M10 5H5v14h5M15 8l4 4-4 4M19 12H9" /></svg>)
export const GridIcon = (p: P) => (<svg {...base(p)}><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></svg>)
export const AlertIcon = (p: P) => (<svg {...base(p)}><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18v.01" /></svg>)
export const UserIcon = (p: P) => (<svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></svg>)
