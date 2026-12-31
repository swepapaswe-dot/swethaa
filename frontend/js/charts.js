/* ==========================================================================
   CorpFlow Chart.js Visualizations
   ========================================================================== */

window.CF = window.CF || {};

(function (CF) {
  const instances = {};

  function destroyAll() {
    Object.keys(instances).forEach((key) => {
      if (instances[key]) {
        instances[key].destroy();
        delete instances[key];
      }
    });
  }

  function createOrReplace(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === 'undefined') return null;
    if (instances[id]) {
      instances[id].destroy();
    }
    instances[id] = new Chart(canvas.getContext('2d'), config);
    return instances[id];
  }

  const PALETTE = ['#2563eb', '#0ea5e9', '#16a34a', '#d97706', '#7c3aed', '#dc2626'];

  function renderProjectStatusChart(canvasId, dataMap = {}) {
    const labels = Object.keys(dataMap);
    const values = Object.values(dataMap);
    if (!labels.length) {
      labels.push('No Projects');
      values.push(1);
    }
    return createOrReplace(canvasId, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data: values,
            backgroundColor: Object.keys(dataMap).length ? PALETTE : ['#e2e8f0'],
            borderWidth: 2,
            borderColor: '#ffffff',
            hoverOffset: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { usePointStyle: true, padding: 14, font: { size: 12 } }
          }
        }
      }
    });
  }

  function renderTaskStatusChart(canvasId, dataMap = {}) {
    const ordered = ['Pending', 'In Progress', 'Completed'];
    const values = ordered.map((k) => dataMap[k] || 0);
    return createOrReplace(canvasId, {
      type: 'bar',
      data: {
        labels: ordered,
        datasets: [
          {
            label: 'Tasks',
            data: values,
            backgroundColor: ['#f59e0b', '#2563eb', '#16a34a'],
            borderRadius: 8,
            maxBarThickness: 54
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748b' },
            grid: { color: '#eef2f7' }
          },
          x: {
            ticks: { color: '#475569', font: { weight: '600' } },
            grid: { display: false }
          }
        }
      }
    });
  }

  function renderPayrollTrendChart(canvasId, trend = []) {
    const labels = trend.length ? trend.map((t) => t.label) : ['No Data'];
    const values = trend.length ? trend.map((t) => t.totalNet) : [0];
    return createOrReplace(canvasId, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Total Net Payroll ($)',
            data: values,
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            fill: true,
            tension: 0.35,
            borderWidth: 2.5,
            pointRadius: 4,
            pointBackgroundColor: '#2563eb',
            pointBorderColor: '#fff',
            pointBorderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              color: '#64748b',
              callback: (v) => `$${Number(v).toLocaleString()}`
            },
            grid: { color: '#eef2f7' }
          },
          x: {
            ticks: { color: '#475569' },
            grid: { display: false }
          }
        }
      }
    });
  }

  function renderDepartmentChart(canvasId, depts = []) {
    const labels = depts.length ? depts.map((d) => d.department) : ['No Staff'];
    const values = depts.length ? depts.map((d) => d.count) : [0];
    return createOrReplace(canvasId, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Employees',
            data: values,
            backgroundColor: '#0ea5e9',
            borderRadius: 6,
            maxBarThickness: 36
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748b' },
            grid: { color: '#eef2f7' }
          },
          y: {
            ticks: { color: '#334155', font: { weight: '600' } },
            grid: { display: false }
          }
        }
      }
    });
  }

  CF.charts = {
    destroyAll,
    renderProjectStatusChart,
    renderTaskStatusChart,
    renderPayrollTrendChart,
    renderDepartmentChart
  };
})(window.CF);
