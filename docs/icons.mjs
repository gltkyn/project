const paths = {
  feather:'<path d="M4 20 16 8M6 18v-5.3a3 3 0 0 1 .88-2.12l6.56-6.56a4.63 4.63 0 1 1 6.55 6.55L18.55 12H14l2.24 2.24-2.88 2.88a3 3 0 0 1-2.12.88Z"/>',
  plane:'<path d="m21 3-6.35 17.45a.6.6 0 0 1-1.1.04L10 14l-6.5-3.55a.6.6 0 0 1 .05-1.1L21 3ZM10 14 21 3"/>',
  left:'<path d="m15 6-6 6 6 6"/>',
  right:'<path d="m9 6 6 6-6 6"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  tasks:'<rect x="3" y="3" height="18" width="18" rx="5"/><path d="m8 12 3 3 5-6"/>',
  circle:'<circle cx="12" cy="12" r="9"/>',
  dones:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  blocks:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar:'<rect x="3" y="5" height="16" width="18" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h3"/>',
  entries:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Zm0 0v14"/>',
  backup:'<path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M3 3h18a1 1 0 0 1 1 1v4H2V4a1 1 0 0 1 1-1Zm6 9h6"/>',
  restore:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2"/>'
}
export const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>'
