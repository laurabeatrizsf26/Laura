import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { PrivateAccess } from './PrivateAccess';
import './index.css';

const app = <App />;
const isProductionSite = window.location.origin === 'https://laurea-stud.netlify.app';
createRoot(document.getElementById('root')!).render(
  isProductionSite ? <PrivateAccess>{app}</PrivateAccess> : app
);
