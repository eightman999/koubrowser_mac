import Highcharts from 'highcharts';
import 'highcharts/themes/dark-unica';
import 'highcharts/modules/stock';

let initialized = false;

/**
 * 
 */
export function initialize(): void {
  if (! initialized) {
    initialized = true;
  }
}
