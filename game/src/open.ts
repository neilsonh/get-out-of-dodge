const query = new URLSearchParams(location.search)

if (['town', 'bench', 'eye'].some((key) => query.has(key))) await import('./main')
else await import('./atlas')

export {}
