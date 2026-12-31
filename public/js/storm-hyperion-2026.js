/* Compatibility shim: forwards to /js/storm-monolith.js (STORM MONOLITH 4.0.0) */
(function(){ if (!window.StormMonolith && typeof document !== 'undefined') { var s = document.createElement('script'); s.src = '/js/storm-monolith.js'; s.defer = true; document.head.appendChild(s); } })();
