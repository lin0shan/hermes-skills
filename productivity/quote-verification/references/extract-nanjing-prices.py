"""
Extract key door/window material prices from Nanjing monthly information price PDFs.
Usage: python extract-nanjing-prices.py [directory_path]

The PDFs are text-based (produced by Nanjing Construction Cost Information Network),
with a consistent layout: [prev_price] [code] \n [item_name] \n [unit] \n [price_with_tax] [price_ex_tax]

Key pattern: item description may span 2 lines (name line + spec line starting with （).
The price is always 2 lines after the name line (or 3 if spec spans 2 lines).
"""

import pymupdf, re, sys, os
from pathlib import Path

# Mapping: month_label -> filename pattern
def find_pdfs(directory):
    """Find all Nanjing info price PDFs in directory."""
    pdfs = []
    for f in sorted(Path(directory).glob("南京市*建设工程材料市场信息价格.pdf")):
        # Extract year/month from filename
        name = f.name
        # Try 二〇二五年十一月 pattern
        m = re.search(r'二〇二([五六])年(十一|十二|[一二三四五六七八九十])月', name)
        if m:
            year = '2025' if m.group(1) == '五' else '2026'
            month_map = {'一':'01','二':'02','三':'03','四':'04','五':'05','六':'06',
                         '七':'07','八':'08','九':'09','十':'10','十一':'11','十二':'12'}
            month = month_map.get(m.group(2), '??')
            label = f'{year}-{month}'
            pdfs.append((label, str(f)))
    return pdfs


def extract_price(full_text, name_pattern, price_offset=2):
    """Find item by name regex, return price N lines after match."""
    lines = full_text.split('\n')
    for j, line in enumerate(lines):
        if re.search(name_pattern, line):
            # Check if next line is continuation (starts with （)
            offset = price_offset
            if j+1 < len(lines) and lines[j+1].strip().startswith('（'):
                offset += 1
            price_line = lines[j+offset].strip() if j+offset < len(lines) else ''
            nums = re.findall(r'[\d,]+\\.?\\d*', price_line)
            big_nums = [n for n in nums if float(n.replace(',','')) > 10]
            return big_nums[0] if big_nums else (nums[0] if nums else None)
    return None


def extract_worker(full_text, name_pattern):
    """Find worker wage. Price is 2 lines after name (unit line then price)."""
    lines = full_text.split('\n')
    for j, line in enumerate(lines):
        if re.search(name_pattern, line):
            price_line = lines[j+2].strip() if j+2 < len(lines) else ''
            nums = re.findall(r'[\d,]+\\.?\\d*', price_line)
            return nums[0] if nums else None
    return None


# Key items to extract
ITEMS = [
    ('断桥铝型材(粉末喷涂)', r'断桥隔热.*粉末喷涂', False, '元/t'),
    ('普通铝型材(粉末喷涂)', r'普通.*粉末喷涂', False, '元/t'),
    ('5+6A+5中空钢化玻璃', r'中空玻璃5mm钢化白玻\\+6A\\+5mm钢化白玻', False, '元/㎡'),
    ('60-65断桥铝平开窗(含安装)', r'60-65.*断桥.*平开', False, '元/㎡'),
    ('70断桥铝平开窗(含安装)', r'70系列.*断桥.*平开', False, '元/㎡'),
    ('100-105断桥铝推拉窗(含安装)', r'100-105.*断桥.*推拉', False, '元/㎡'),
    ('金属制品安装工', r'金属.*安装工', True, '元/工日'),
    ('玻璃工', r'^玻璃工$', True, '元/工日'),
]


if __name__ == '__main__':
    directory = sys.argv[1] if len(sys.argv) > 1 else '.'
    pdfs = find_pdfs(directory)
    
    if not pdfs:
        print(f"No Nanjing info price PDFs found in {directory}")
        sys.exit(1)
    
    # Print table header
    months = [m[0] for m in pdfs]
    header = '| 材料项目 | ' + ' | '.join(months) + ' | 单位 |'
    sep = '|------|' + '|'.join(['------' for _ in months]) + '|------|'
    print(header)
    print(sep)
    
    for label, pat, is_worker, unit in ITEMS:
        prices = []
        for _, fname in pdfs:
            doc = pymupdf.open(fname)
            full = ''.join(page.get_text() for page in doc)
            doc.close()
            
            if is_worker:
                price = extract_worker(full, pat)
            else:
                price = extract_price(full, pat)
            prices.append(price if price else '-')
        
        print(f'| {label} | ' + ' | '.join(prices) + f' | {unit} |')
