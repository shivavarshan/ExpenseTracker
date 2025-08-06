import React from "react";
import TransactionInfoCard from "../Cards/TransactionInfoCard";
import moment from "moment";
import { LuDownload } from "react-icons/lu";

const IncomeList = ({ transactions, onDelete, onDownload }) => {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <h5 className="text-lg">Income Sources</h5>

        <button className="card-btn" onClick={onDownload}>
          <LuDownload className="text-base" /> Download
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2">
        {transactions?.map((income) => {
          // Check if date is valid
          let dateStr = '';
          if (income.date && moment(income.date).isValid() && income.date !== 'Invalid date') {
            dateStr = moment(income.date).format("Do MMM YYYY");
          } else if (income.upiId) {
            dateStr = income.upiId;
          } else {
            dateStr = 'UPI';
          }
          return (
            <TransactionInfoCard
              key={income._id}
              title={income.source}
              icon={income.icon}
              date={dateStr}
              amount={income.amount}
              type="income"
              onDelete={() => onDelete(income._id)}
            />
          );
        })}
      </div>
    </div>
  );
};

export default IncomeList;
