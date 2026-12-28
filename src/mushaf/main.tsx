import '../utils/demo';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {followNewBuild} from '../utils/freshBuild';

followNewBuild();

createRoot(document.getElementById('root')!).render(<App />);
