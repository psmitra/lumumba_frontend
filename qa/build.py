from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule
from openpyxl.utils import get_column_letter as L

pages = [("General Market", "/general-market-list"), ("Farmers Market", "/farmers-market-list"), ("Art", "/arts-list"),
         ("Business Funding", "/business-funding-list"), ("Capital Investors", "/capital-investors-list"), ("Donation", "/donation-list"),
         ("Education", "/education-list"), ("Healthcare", "/healthcare-list"), ("Hire", "/hire-list"), ("Media", "/media-list"),
         ("Production Hub", "/production-hub-list"), ("Real Estate", "/realestate-list"), ("Roadside", "/roadside-assistance"),
         ("Travel", "/travel-list"), ("Work", "/work-list")]

T = [
    ("Layout", "Card style matches General Market", "Open the page on desktop", "Same card look: image left, title, buttons, bottom price/info bar"),
    ("Layout", "No horizontal scroll on phone", "Open at 375px width, scroll down the page", "No sideways scrolling on any card"),
    ("Layout", "Long text does not get cut", "Check a card with a long title, price or address", "Text wraps fully, nothing clipped"),
    ("Layout", "Bottom bar fills full width", "Look at the bar under each card", "Bar is full width, button sits inside with equal padding"),
    ("Images", "Hover zoom works (desktop)", "Move mouse over a card image", "Zoom appears, image is not stretched"),
    ("Images", "Drum + magnifier same corner", "Compare phone and desktop view", "Both icons in the same corner on phone and desktop"),
    ("Images", "Arrows/dots only if 2+ images", "Check a 1-image card and a multi-image card", "1 image: no arrows, no dots. 2+ images: arrows and dots show"),
    ("Images", "Slider arrows and dots work", "Click next/prev and a dot on a multi-image card", "Image changes correctly"),
    ("Images", "Click image opens gallery", "Click an image", "Full-screen gallery opens with all images of that card; close works"),
    ("Buttons", "Contact button", "Click Contact (logged in as a non-owner)", "Contact popup opens for the right item"),
    ("Buttons", "Wish list add/remove", "Click Add to Wish List twice", "Heart/text toggles, item appears/disappears in wish list"),
    ("Buttons", "Add to Cart / main action button", "Click Add to Cart (or Request Funding / Donate etc.)", "Correct action runs, cart count updates"),
    ("Buttons", "Button icons and alignment", "Look at all buttons", "Icons shown, text centered, no tiny or stretched buttons"),
    ("Read More", "Read More shows only for long text", "Compare a short and a long description", "Short: no Read More. Long: Read More shows"),
    ("Read More", "Read More modal", "Click Read More", "Modal opens with full details, price and Close button; Close works"),
    ("Owner", "Edit and Delete buttons (owner)", "Log in as the item owner", "Edit at top, Delete on the right of the bottom bar"),
    ("Owner", "Delete confirmation", "Click Delete", "Warning popup appears; item removed only after confirm"),
    ("Data", "Prices / currency correct", "Check price on a few cards", "Price shows in the local currency of the seller/user, quantity shown where relevant"),
    ("Data", "Pagination works", "Go to page 2 and back", "Cards change, no errors, styling stays the same"),
    ("Data", "Empty state", "Open page with no data (or filter with no result)", "Friendly empty message, no error"),
    ("Search", "Search / filter / distance", "Type a word, change distance or km/mi, press Search", "Results update correctly"),
    ("Media", "Audio/video supported media", "Open a card with audio or video", "Player shows and plays"),
    ("General", "No console errors", "Open browser DevTools console", "No red errors on load or while using buttons"),
    ("General", "Page loads, no 500/404", "Open the URL", "Status 200 and content visible within a few seconds"),
]

thin = Side(style="thin", color="BFBFBF")
B = Border(left=thin, right=thin, top=thin, bottom=thin)
hdr = PatternFill("solid", fgColor="1F3864")
inp = PatternFill("solid", fgColor="FFF2CC")


def F(**k):
    return Font(name="Arial", size=k.pop("size", 10), **k)


wb = Workbook()

ws = wb.active
ws.title = "Read Me"
rows = [
    ("Listing Pages QA Checklist", None),
    ("How to use", None),
    ("1", "Open the 'QA Matrix' sheet. Each row is one test, each column is one listing page."),
    ("2", "Test the page, then pick Pass, Fail, N/A or Blocked in the yellow cell."),
    ("3", "For any Fail, write it in the 'Bug Log' sheet (page, test ID, what happened, device)."),
    ("4", "'Summary' fills itself with counts and Pass % per page. Do not edit it."),
    ("Yellow cells", "are the cells you fill in. Everything else is formulas or fixed text."),
    ("Test on", "Desktop (1200px+) and phone (375px). Log the device in the Bug Log."),
    ("Test accounts", "Use a normal buyer for most tests and the item owner for the 'Owner' tests."),
    ("Example", "Row 1 in 'Bug Log' is a sample entry; overwrite or delete it."),
]
for i, (a, b) in enumerate(rows, 1):
    ws.cell(i, 1, a).font = F(bold=True, size=14 if i == 1 else 10)
    if b:
        ws.cell(i, 2, b).font = F()
ws.column_dimensions["A"].width = 18
ws.column_dimensions["B"].width = 100

m = wb.create_sheet("QA Matrix")
m.append(["ID", "Area", "Test", "Steps", "Expected result"] + [p[0] for p in pages])
m.append(["", "", "", "URL", ""] + [p[1] for p in pages])
for i, t in enumerate(T, 1):
    m.append([f"T{i:02d}", *t] + [None] * len(pages))
nr = len(T) + 2
c0 = 6
c1 = c0 + len(pages) - 1
for c in range(1, c1 + 1):
    h = m.cell(1, c)
    h.font = F(bold=True, color="FFFFFF")
    h.fill = hdr
    h.alignment = Alignment(wrap_text=True, horizontal="center", vertical="center")
    h.border = B
    u = m.cell(2, c)
    u.font = F(italic=True, size=9, color="595959")
    u.alignment = Alignment(horizontal="center", wrap_text=True)
    u.border = B
for r in range(3, nr + 1):
    for c in range(1, c1 + 1):
        x = m.cell(r, c)
        x.border = B
        x.font = F()
        x.alignment = Alignment(wrap_text=True, vertical="top", horizontal="center" if c >= c0 else "left")
        if c >= c0:
            x.fill = inp
for col, w in zip("ABCDE", (6, 10, 32, 40, 48)):
    m.column_dimensions[col].width = w
for c in range(c0, c1 + 1):
    m.column_dimensions[L(c)].width = 14
m.row_dimensions[1].height = 32
m.freeze_panes = m.cell(3, c0)
dv = DataValidation(type="list", formula1='"Pass,Fail,N/A,Blocked"', allow_blank=True)
m.add_data_validation(dv)
rng = f"{L(c0)}3:{L(c1)}{nr}"
dv.add(rng)
for txt, col in (("Pass", "C6EFCE"), ("Fail", "FFC7CE"), ("Blocked", "FFEB9C"), ("N/A", "D9D9D9")):
    m.conditional_formatting.add(rng, CellIsRule(operator="equal", formula=[f'"{txt}"'], fill=PatternFill("solid", bgColor=col, fgColor=col)))

s = wb.create_sheet("Summary")
s.append(["Listing page", "URL", "Pass", "Fail", "Blocked", "N/A", "Not tested", "Pass % (of tested)"])
for j, (n, u) in enumerate(pages):
    r = j + 2
    col = L(c0 + j)
    R = f"'QA Matrix'!{col}$3:{col}${nr}"
    s.append([n, u, f'=COUNTIF({R},"Pass")', f'=COUNTIF({R},"Fail")', f'=COUNTIF({R},"Blocked")', f'=COUNTIF({R},"N/A")',
              f'=ROWS({R})-SUM(C{r}:F{r})', f'=IF(C{r}+D{r}=0,"-",C{r}/(C{r}+D{r}))'])
tr = len(pages) + 2
s.append(["Total", ""] + [f"=SUM({L(c)}2:{L(c)}{tr-1})" for c in range(3, 8)] + [f'=IF(C{tr}+D{tr}=0,"-",C{tr}/(C{tr}+D{tr}))'])
for c in range(1, 9):
    h = s.cell(1, c)
    h.font = F(bold=True, color="FFFFFF")
    h.fill = hdr
    h.alignment = Alignment(horizontal="center", wrap_text=True)
    h.border = B
for r in range(2, tr + 1):
    for c in range(1, 9):
        x = s.cell(r, c)
        x.font = F(bold=(r == tr))
        x.border = B
        if c >= 3:
            x.alignment = Alignment(horizontal="center")
    s.cell(r, 8).number_format = "0%"
for col, w in zip("ABCDEFGH", (20, 28, 9, 9, 10, 9, 12, 18)):
    s.column_dimensions[col].width = w
s.freeze_panes = "A2"

b = wb.create_sheet("Bug Log")
bh = ["#", "Page", "Test ID", "Device / browser", "What happened", "Expected", "Severity", "Status", "Screenshot / link", "Tested by", "Date"]
b.append(bh)
b.append([1, "Roadside", "T03", "Desktop 1900px, Chrome", "Long address cut off at the right edge", "Address wraps fully", "Medium", "Open", "", "QA", "2026-11-25"])
for _ in range(40):
    b.append([None] * len(bh))
for c in range(1, len(bh) + 1):
    h = b.cell(1, c)
    h.font = F(bold=True, color="FFFFFF")
    h.fill = hdr
    h.border = B
    h.alignment = Alignment(wrap_text=True, horizontal="center")
    for r in range(2, 43):
        x = b.cell(r, c)
        x.border = B
        x.font = F()
        x.fill = inp
        x.alignment = Alignment(wrap_text=True, vertical="top")
for col, w in zip("ABCDEFGHIJK", (5, 18, 9, 22, 40, 34, 11, 12, 26, 14, 12)):
    b.column_dimensions[col].width = w
for f, cell in (('"Low,Medium,High,Critical"', "G2:G42"), ('"Open,Fixed,Retest,Closed"', "H2:H42")):
    d = DataValidation(type="list", formula1=f, allow_blank=True)
    b.add_data_validation(d)
    d.add(cell)
b.freeze_panes = "A2"
wb.save("G:/ATBTM-socal-media/qa/Listing_QA_Checklist.xlsx")
