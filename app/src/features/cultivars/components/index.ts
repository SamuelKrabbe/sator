// CultivarDetails is deliberately absent: it is loaded lazily by CultivarList,
// and re-exporting it here put it back in the main bundle's graph, so the
// lazy() boundary produced no chunk at all. Import it by path if it ever needs
// a second call site.
export * from './CultivarList';
