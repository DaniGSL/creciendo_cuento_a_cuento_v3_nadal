/** Botón principal del panel de acceso, con indicador de carga. */
export default function PrimaryButton({
  loading = false,
  loadingText,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  loadingText?: string;
}) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className="w-full py-3 px-6 rounded-pill font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      style={{
        background:
          "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
        borderRadius: "var(--radius-pill)",
      }}
    >
      {loading ? (
        <span className="flex items-center justify-center gap-2">
          <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          {loadingText}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
