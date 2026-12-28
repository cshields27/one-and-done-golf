import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { demoApi } from './data/demo';
import { supabaseApi } from './data/supabase';
import './styles.css';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
// Adding ?demo to the address opens the sample league, which never touches the real one.
const demo = new URLSearchParams(location.search).has('demo');
const api = url && key && !demo ? supabaseApi(url, key) : demoApi();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App api={api} />
  </StrictMode>,
);
