import './styles/m2.css';
import './styles/legacy.css';
import './styles/app.css';
import { mount } from 'svelte';
import App from './App.svelte';

// Simuliertes Spiel im Browser, nur in der Entwicklung (siehe dev/sim.ts)
if (import.meta.env.DEV && new URLSearchParams(location.search).has('sim')) await import('./dev/sim');

mount(App, { target: document.getElementById('root')! });
