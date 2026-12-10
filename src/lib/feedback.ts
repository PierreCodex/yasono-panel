// Confirmación de la última acción («Plan activado · Bodega Lucho»), en la parte superior de la pantalla.
import { createContext, useContext } from 'react';

export const FeedbackContext = createContext<(text: string) => void>(() => undefined);

export const useFeedback = () => useContext(FeedbackContext);
