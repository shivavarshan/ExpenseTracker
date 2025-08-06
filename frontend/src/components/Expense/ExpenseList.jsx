import React from "react";
import TransactionInfoCard from "../Cards/TransactionInfoCard";
import moment from "moment";
import { LuDownload } from "react-icons/lu";

const ExpenseList = ({ transactions, onDelete, onDownload }) => {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <h5 className="text-lg">All Expanses</h5>

        <button className="card-btn" onClick={onDownload}>
          <LuDownload className="text-base" /> Download
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2">
        {transactions?.map((expense) => {
          // Check if date is valid
          let dateStr = '';
          if (expense.date && moment(expense.date).isValid() && expense.date !== 'Invalid date') {
            dateStr = moment(expense.date).format("Do MMM YYYY");
          } else if (expense.upiId) {
            dateStr = expense.upiId;
          } else {
            dateStr = 'UPI';
          }
          return (
            <TransactionInfoCard
              key={expense._id}
              title={expense.category}
              icon={expense.icon}
              date={dateStr}
              amount={expense.amount}
              type="expense"
              onDelete={() => onDelete(expense._id)}
            />
          );
        })}
      </div>
    </div>
  );
};

export default ExpenseList;
