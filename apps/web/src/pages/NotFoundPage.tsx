import { Link } from 'react-router';
import { EmptyState } from '../components/feedback/states';

export function NotFoundPage() {
  return (
    <EmptyState
      title="Esta página no existe."
      hint="Puede que el enlace esté mal escrito o que la oferta ya no esté disponible."
      action={
        <Link to="/" className="font-medium underline underline-offset-4">
          Ir al panorama
        </Link>
      }
    />
  );
}
