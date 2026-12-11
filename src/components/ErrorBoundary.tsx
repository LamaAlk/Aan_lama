import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  declare state: ErrorBoundaryState;
  declare props: { children: React.ReactNode };

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'حدث خطأ غير متوقع',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen w-full bg-[#F4F4F6] dark:bg-[#141318] text-[#454448] dark:text-[#F4F4F6] flex items-center justify-center p-6 font-tajawal"
        >
          <div className="max-w-sm w-full bg-[#FFFFFF] dark:bg-[#1D1C24] rounded-2xl p-5 text-center space-y-3 shadow-lg">
            <div className="text-sm font-bold font-alexandria">تعذر عرض هذه الصفحة مؤقتاً</div>
            <p className="text-xs opacity-75">
              يمكنك إعادة تحميل الصفحة أو العودة للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2 rounded-xl bg-[#E6E2F0] text-[#454448] text-xs font-alexandria font-bold cursor-pointer"
            >
              إعادة التحميل
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
