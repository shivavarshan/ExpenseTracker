import React from "react";

const Modal = ({ isOpen, onClose, children, title, context }) => {
  if (!isOpen) return null;

  // Determine if this modal is from Expense.jsx or Income.jsx
  const isExpenseOrIncome = context === 'expense' || context === 'income';

  return (
    <div className="fixed top-0 right-0 left-0 z-50 flex justify-center items-center w-full h-[calc(100%-1rem)] max-h-full overflow-y-auto overflow-x-hidden bg-black/20 bg-opacity-50">
      <div className="relative p-4 w-full max-w-2xl max-h-full">
        {/* Modal content */}
        <div
          className={
            isExpenseOrIncome
              ? "relative bg-white rounded-lg shadow-sm"
              : "relative bg-white rounded-lg shadow-sm dark:bg-gray-700"
          }
          style={isExpenseOrIncome ? { background: '#fff', color: '#333' } : {}}
        >
          {/* Modal header */}
          <div
            className={
              isExpenseOrIncome
                ? "flex items-center justify-between p-4 md:p-5 border-b rounded-t border-gray-200"
                : "flex items-center justify-between p-4 md:p-5 border-b rounded-t dark:border-gray-600 border-gray-200"
            }
            style={isExpenseOrIncome ? { background: '#fff', color: '#333' } : {}}
          >
            <h3
              className={isExpenseOrIncome ? "text-lg font-medium" : "text-lg font-medium text-gray-900 dark:text-white"}
              style={isExpenseOrIncome ? { color: '#333' } : {}}
            >
              {title}
            </h3>
            <button
              type="button"
              className={
                isExpenseOrIncome
                  ? "text-gray-500 bg-transparent hover:bg-gray-100 hover:text-gray-900 rounded-lg text-sm w-8 h-8 inline-flex justify-center items-center border border-gray-200 cursor-pointer"
                  : "text-gray-400 bg-transparent hover:bg-gray-200 hover:text-gray-900 rounded-lg text-sm w-8 h-8 inline-flex justify-center items-center dark:hover:bg-gray-600 dark:hover:text-white cursor-pointer"
              }
              style={isExpenseOrIncome ? { border: '1px solid #eee', color: '#333', background: '#fff' } : {}}
              onClick={onClose}
            >
              <svg
                className="w-3 h-3"
                aria-hidden="true"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 14 14"
              >
                <path
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="m1 1 6 6m0 0 6 6M7 7l6-6M7 7l-6 6"
                />
              </svg>
            </button>
          </div>
          {/* Modal body */}
          <div
            className="p-4 md:p-5 space-y-4"
            style={isExpenseOrIncome ? { background: '#fff', color: '#333' } : {}}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
