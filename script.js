flatpickr("#start", {
  dateFormat: "Y-m-d",
  onChange: updateResult
});
flatpickr("#end", {
  dateFormat: "Y-m-d",
  onChange: updateResult
});

function calcDiff(startDate, endDate, unit) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (isNaN(start) || isNaN(end)) return null;
  const diffTime = end - start;
  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  switch (unit) {
    case 'days': return `${Math.floor(diffDays)} days`;
    case 'hours': return `${Math.floor(diffDays * 24)} hours`;
    case 'weeks': return `${(diffDays / 7).toFixed(2)} weeks`;
    case 'months': return `${(diffDays / 30).toFixed(2)} months`;
    case 'percentYear': return `${((diffDays / 365) * 100).toFixed(2)}% of a year`;
    default: return null;
  }
}

function updateResult() {
  const start = document.getElementById('start').value;
  const end = document.getElementById('end').value;
  const unit = document.getElementById('unit').value;
  const resultContainer = document.getElementById('result');

  const result = calcDiff(start, end, unit);
  resultContainer.textContent = result !== null 
    ? `Difference: ${result}` 
    : 'Please select valid dates.';
}

document.getElementById('unit').addEventListener('change', updateResult);

document.getElementById('copyBtn').addEventListener('click', () => {
  const resultText = document.getElementById('result').textContent;
  navigator.clipboard.writeText(resultText).then(() => {
    alert("Result copied to clipboard!");
  });
});
