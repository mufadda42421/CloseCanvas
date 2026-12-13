import { ShapeTool } from './ShapeTool';

export class RectangleTool extends ShapeTool {
  constructor() {
    super('rectangle');
  }
}

export class RoundedRectangleTool extends ShapeTool {
  constructor() {
    super('rounded-rectangle');
  }
}
