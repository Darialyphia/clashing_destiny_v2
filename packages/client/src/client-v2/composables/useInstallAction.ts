import { useInstall } from '@/shared/composables/useInstall';
import { useDrawers } from './useDrawers';

/** What a button that installs the game does: the browser asks, or the drawer explains how to do it by hand. */
export const useInstallAction = () => {
  const { method, prompt } = useInstall();
  const { toggle } = useDrawers();

  return () => {
    if (method.value === 'prompt') void prompt();
    else toggle('install');
  };
};
